'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const govtDataset = require('../lib/govt-dataset');
const medicineMatcher = require('../lib/medicine-matcher');
const { recordAudit } = require('../lib/audit');
const {
  applyCors,
  readJsonBody,
  sanitizeText,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 64 * 1024;
const PINCODE_REGEX = /^\d{6}$/;

function isRxRequiredSchedule(scheduleClass, catalogMed, item) {
  const sc = String(scheduleClass || '').trim().toUpperCase();
  if (sc === 'H' || sc === 'H1' || sc === 'X') return true;
  if (sc === 'OTC') {
    return Boolean(item && (item.rxRequired === true || item.rx_required === true));
  }
  if (catalogMed && catalogMed.rx_required === true) return true;
  if (item && (item.rxRequired === true || item.rx_required === true)) return true;
  // Non-empty unrecognized schedule class defaults safely to Rx-required
  if (sc && sc !== 'OTC') return true;
  return false;
}

function findMatchingInventoryItem(storeInventory, item, catalogMed) {
  if (!Array.isArray(storeInventory) || storeInventory.length === 0) return null;
  const code = sanitizeText(item.drugCode || item.drug_code || '', 80).toLowerCase();
  if (code) {
    const byCode = storeInventory.find((r) => String(r.drug_code || '').toLowerCase() === code);
    if (byCode) return byCode;
  }
  const rawName = String(item.name || item.brandName || '').trim().toLowerCase();
  if (rawName) {
    const byBrand = storeInventory.find(
      (r) =>
        String(r.brand_name || '').toLowerCase() === rawName ||
        String(r.medicine_name || '').toLowerCase() === rawName
    );
    if (byBrand) return byBrand;
  }
  if (catalogMed && catalogMed.pmbjp_code) {
    const byPmbjp = storeInventory.find(
      (r) => String(r.drug_code || '').toLowerCase() === String(catalogMed.pmbjp_code).toLowerCase()
    );
    if (byPmbjp) return byPmbjp;
  }
  if (catalogMed) {
    const parsed = medicineMatcher.parseCompositionLine(
      `${catalogMed.chemical_salt || ''} ${catalogMed.strength || ''} ${catalogMed.form || ''}`.trim()
    );
    if (parsed.salt_normalized && parsed.strength_normalized && parsed.form_normalized) {
      return (
        storeInventory.find(
          (r) =>
            r.salt_normalized === parsed.salt_normalized &&
            r.strength_normalized === parsed.strength_normalized &&
            r.form_normalized === parsed.form_normalized &&
            (r.release_type || 'ir') === (parsed.release_type || 'ir')
        ) || null
      );
    }
  }
  return null;
}

module.exports = async function handler(req, res) {
  if (!applyCors(req, res)) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const session = auth.requirePatientSession(req);

    if (req.method === 'GET') {
      const orders = await db.listOrders({ userEmail: session.user.email });
      return sendJson(res, 200, { orders });
    }

    if (req.method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req, MAX_BODY_BYTES);
      } catch (err) {
        return sendJson(res, Number(err && err.statusCode) || 400, {
          error: (err && err.message) || 'Invalid JSON body.'
        });
      }

      const orderType = String(body.orderType || body.order_type || '').trim().toLowerCase();
      if (orderType !== 'medicine' && orderType !== 'pathology') {
        return sendJson(res, 400, {
          error: 'orderType must be either "medicine" or "pathology".'
        });
      }

      const paymentMethod = String(body.paymentMethod || body.payment_method || '').trim().toLowerCase();
      if (paymentMethod !== 'cod_order_request') {
        return sendJson(res, 400, {
          error: 'Only Cash-on-Delivery order requests (paymentMethod: "cod_order_request") are supported.'
        });
      }

      const partnerId = sanitizeText(body.partnerId || body.partner_id || '', 120);
      if (!partnerId) {
        return sendJson(res, 400, { error: 'partnerId is required.' });
      }

      const deliveryAddress = sanitizeText(body.deliveryAddress || body.delivery_address || '', 400);
      if (!deliveryAddress || deliveryAddress.length < 5) {
        return sendJson(res, 400, {
          error: 'Please enter a valid delivery/collection address (at least 5 characters).'
        });
      }

      const pincode = String(body.pincode || '').trim();
      if (!PINCODE_REGEX.test(pincode)) {
        return sendJson(res, 400, { error: 'Please enter a valid 6-digit Indian pincode.' });
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0 || rawItems.length > 30) {
        return sendJson(res, 400, { error: 'Order must contain between 1 and 30 items.' });
      }

      const scanId = sanitizeText(body.scanId || body.scan_id || '', 120) || null;
      let referencedScan = null;
      if (scanId) {
        referencedScan = await db.getPrescriptionScanById(scanId);
        if (!referencedScan) {
          return sendJson(res, 404, { error: 'Referenced prescription scan was not found.' });
        }
        if (referencedScan.user_email !== session.user.email) {
          return sendJson(res, 403, {
            error: 'Forbidden: you do not have access to the referenced prescription scan.'
          });
        }
      }

      let partner = null;
      let normalizedItems = [];
      let orderRequiresRx = false;

      if (orderType === 'medicine') {
        partner = await db.getMedicalStoreById(partnerId);
        if (!partner) {
          return sendJson(res, 404, { error: 'Selected partner medical store was not found.' });
        }
        if (partner.active === false) {
          return sendJson(res, 400, { error: 'Selected partner medical store is currently inactive.' });
        }

        const storeInventory = await db.listStoreInventory(partner.id);

        for (const item of rawItems) {
          if (!item || typeof item !== 'object') {
            return sendJson(res, 400, { error: 'Each order item must be a valid object.' });
          }
          const rawQty =
            item.qty === undefined || item.qty === null
              ? 1
              : typeof item.qty === 'boolean' || (typeof item.qty === 'string' && !item.qty.trim())
                ? NaN
                : Number(item.qty);
          if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 50) {
            return sendJson(res, 400, {
              error: 'Item quantity (qty) must be an integer between 1 and 50.'
            });
          }
          const qty = rawQty;

          const hasCatalogId =
            item.catalogId !== undefined && item.catalogId !== null && String(item.catalogId).trim() !== '';
          let catalogMed = null;
          if (hasCatalogId) {
            catalogMed = govtDataset.getMedicineById(item.catalogId);
            if (!catalogMed) {
              return sendJson(res, 400, {
                error: `Invalid catalogId "${sanitizeText(String(item.catalogId), 60)}": not found in dataset.`
              });
            }
          } else {
            catalogMed = govtDataset.matchMedicine(
              `${item.name || item.brandName || ''} ${item.salt || item.chemicalSalt || ''}`.trim()
            ).matched;
          }

          const invItem = findMatchingInventoryItem(storeInventory, item, catalogMed);
          const scheduleClass = String(
            item.schedule_class ||
              item.scheduleClass ||
              (invItem && invItem.schedule_class) ||
              (catalogMed && catalogMed.schedule_class) ||
              (catalogMed && catalogMed.rx_required === true ? 'H' : catalogMed ? 'OTC' : '')
          )
            .trim()
            .toUpperCase();

          // Check mandatory Rx requirement
          if (isRxRequiredSchedule(scheduleClass, catalogMed, item)) {
            orderRequiresRx = true;
          }

          // Reject out-of-stock items at the selected medical store
          if (invItem) {
            if (!invItem.in_stock || Number(invItem.stock_qty) <= 0 || Number(invItem.stock_qty) < qty) {
              return sendJson(res, 400, {
                error: `Item "${sanitizeText(item.name || invItem.medicine_name || invItem.drug_code, 120)}" is currently out of stock at ${partner.name}.`,
                code: 'OUT_OF_STOCK',
                drugCode: invItem.drug_code
              });
            }
          }

          // Enforce pharmacist approval + doctor-consult acknowledgement for substitutes
          const isSubstitute = Boolean(item.isSubstitute || item.is_substitute);
          if (isSubstitute) {
            const pharmacistApproved = Boolean(item.pharmacistApproved || item.pharmacist_approved);
            const doctorConsultAck = Boolean(
              item.doctorConsultAcknowledged || item.doctor_consult_acknowledged
            );
            if (!pharmacistApproved || !doctorConsultAck) {
              return sendJson(res, 400, {
                error:
                  'Ordering a substitute medicine requires both pharmacist approval and explicit doctor-consultation acknowledgement.',
                code: 'SUBSTITUTE_ACK_REQUIRED'
              });
            }
          }

          let unitPrice;
          let itemName;
          let saltName;
          let catalogId = null;

          if (catalogMed) {
            catalogId = catalogMed.id;
            itemName = sanitizeText(item.name || catalogMed.brand_name, 140);
            saltName = sanitizeText(item.salt || catalogMed.chemical_salt, 180);
            unitPrice =
              invItem && Number(invItem.store_price) > 0 && item.drug_code
                ? Number(invItem.store_price)
                : Number(catalogMed.jan_aushadhi_rate);
          } else if (invItem && Number(invItem.store_price) > 0) {
            itemName = sanitizeText(item.name || invItem.medicine_name, 140);
            saltName = sanitizeText(item.salt || invItem.salt_normalized, 180);
            unitPrice = Number(invItem.store_price);
          } else {
            itemName = sanitizeText(item.name || item.brandName || '', 140);
            saltName = sanitizeText(item.salt || item.chemicalSalt || '', 180);
            const fallbackPrice = Number(item.unitPrice || item.price || 0);
            if (!itemName || !Number.isFinite(fallbackPrice) || fallbackPrice <= 0 || fallbackPrice > 50000) {
              return sendJson(res, 400, {
                error: `Invalid medicine item "${itemName || 'unknown'}".`
              });
            }
            unitPrice = Number(fallbackPrice.toFixed(2));
          }

          const lineTotal = Number((unitPrice * qty).toFixed(2));
          normalizedItems.push({
            catalogId,
            drugCode: invItem ? invItem.drug_code : sanitizeText(item.drugCode || item.drug_code || '', 60) || null,
            name: itemName,
            salt: saltName,
            schedule_class: scheduleClass || 'OTC',
            isSubstitute,
            qty,
            unitPrice,
            lineTotal
          });
        }

        // MANDATORY PRESCRIPTION ENFORCEMENT:
        // Any Schedule H / H1 / X / rxRequired medicine order MUST link an Admin-approved prescription scan!
        if (orderRequiresRx) {
          if (!scanId || !referencedScan) {
            return sendJson(res, 400, {
              error:
                'A valid Admin-approved prescription (scanId) is required to order Schedule H, H1, or X prescription medicines.',
              code: 'RX_REQUIRED'
            });
          }
          if (referencedScan.status !== 'approved') {
            return sendJson(res, 403, {
              error: `Prescription must be verified by a pharmacist and receive final Admin approval before ordering Rx medicines (current status: ${referencedScan.status}).`,
              code: 'RX_NOT_APPROVED',
              status: referencedScan.status
            });
          }
        }
      } else {
        partner = await db.getPathologyLabById(partnerId);
        if (!partner) {
          return sendJson(res, 404, { error: 'Selected partner pathology lab was not found.' });
        }
        if (partner.active === false) {
          return sendJson(res, 400, { error: 'Selected partner pathology lab is currently inactive.' });
        }

        const labPackages = Array.isArray(partner.packages) ? partner.packages : [];
        for (const item of rawItems) {
          if (!item || typeof item !== 'object') continue;
          const pkgId = sanitizeText(item.packageId || item.id || '', 80);
          const pkgName = sanitizeText(item.name || '', 160);
          const matchedPkg = labPackages.find(
            (p) =>
              (pkgId && String(p.id) === pkgId) ||
              (pkgName && String(p.name).toLowerCase() === pkgName.toLowerCase())
          );
          if (!matchedPkg) {
            return sendJson(res, 400, {
              error: `Pathology package "${pkgId || pkgName || 'unknown'}" is not offered by ${partner.name}.`
            });
          }
          const price = Number(matchedPkg.price || 0);
          normalizedItems.push({
            packageId: matchedPkg.id,
            name: matchedPkg.name,
            turnaround: matchedPkg.turnaround || '',
            fasting: Boolean(matchedPkg.fasting),
            qty: 1,
            price,
            lineTotal: price
          });
        }
      }

      if (normalizedItems.length === 0) {
        return sendJson(res, 400, { error: 'No valid order items provided.' });
      }

      const totalAmount = Number(
        normalizedItems.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0).toFixed(2)
      );

      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const scheduledDate = sanitizeText(body.scheduledDate || body.scheduled_date || '', 40) ||
        (orderType === 'pathology' ? tomorrow : '');
      const scheduledSlot = sanitizeText(body.scheduledSlot || body.scheduled_slot || '', 60) ||
        (orderType === 'pathology' ? '08:00 AM - 10:00 AM' : '');

      const order = await db.createOrder({
        user_id: session.user.id,
        user_email: session.user.email,
        user_name: session.user.full_name,
        user_phone: session.user.phone,
        order_type: orderType,
        partner_id: partner.id,
        partner_name: partner.name,
        scan_id: scanId,
        items: normalizedItems,
        total_amount: totalAmount,
        delivery_address: deliveryAddress,
        pincode,
        scheduled_date: scheduledDate,
        scheduled_slot: scheduledSlot,
        payment_method: 'cod_order_request',
        status: 'placed',
        notes: sanitizeText(body.notes || '', 400)
      });

      const notifTitle =
        orderType === 'medicine'
          ? 'Medicine COD Order Request Placed'
          : 'Home Pathology Checkup Booked (COD)';
      const notifMessage =
        orderType === 'medicine'
          ? `Your Cash-on-Delivery medicine order (₹${totalAmount.toFixed(2)}) has been placed with ${partner.name}.`
          : `Home sample collection (${normalizedItems.map((i) => i.name).join(', ')}) booked with ${partner.name} for ${scheduledDate} (${scheduledSlot}). Pay ₹${totalAmount.toFixed(2)} via COD.`;

      await db.createNotification({
        user_id: session.user.id,
        user_email: session.user.email,
        type: orderType === 'medicine' ? 'medicine_order_placed' : 'pathology_booked',
        title: notifTitle,
        message: notifMessage,
        metadata: {
          orderId: order.id,
          orderType,
          partnerId: partner.id,
          partnerName: partner.name,
          totalAmount,
          rxVerified: orderRequiresRx
        }
      });

      await recordAudit(req, {
        actorEmail: session.user.email,
        actorRole: 'patient',
        actorId: session.user.id,
        action: 'order_placed',
        entityType: 'order',
        entityId: order.id,
        metadata: {
          orderType,
          partnerId: partner.id,
          scanId,
          rxVerified: orderRequiresRx,
          totalAmount
        }
      });

      return sendJson(res, 201, {
        ok: true,
        order
      });
    }

    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Order request failed.'
    });
  }
};
