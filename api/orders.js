'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const govtDataset = require('../lib/govt-dataset');
const {
  applyCors,
  readJsonBody,
  sanitizeText,
  sendJson
} = require('../lib/http');

const MAX_BODY_BYTES = 64 * 1024;
const PINCODE_REGEX = /^\d{6}$/;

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
      if (scanId) {
        const scan = await db.getPrescriptionScanById(scanId);
        if (!scan) {
          return sendJson(res, 404, { error: 'Referenced prescription scan was not found.' });
        }
        if (scan.user_email !== session.user.email) {
          return sendJson(res, 403, {
            error: 'Forbidden: you do not have access to the referenced prescription scan.'
          });
        }
      }

      let partner = null;
      let normalizedItems = [];

      if (orderType === 'medicine') {
        partner = await db.getMedicalStoreById(partnerId);
        if (!partner) {
          return sendJson(res, 404, { error: 'Selected partner medical store was not found.' });
        }
        if (partner.active === false) {
          return sendJson(res, 400, { error: 'Selected partner medical store is currently inactive.' });
        }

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

          let unitPrice;
          let itemName;
          let saltName;
          let catalogId = null;

          if (catalogMed) {
            catalogId = catalogMed.id;
            itemName = sanitizeText(item.name || catalogMed.brand_name, 140);
            saltName = sanitizeText(item.salt || catalogMed.chemical_salt, 180);
            unitPrice = Number(catalogMed.jan_aushadhi_rate);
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
            name: itemName,
            salt: saltName,
            qty,
            unitPrice,
            lineTotal
          });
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
