'use strict';

const auth = require('../lib/auth');
const db = require('../lib/db');
const { applyCors, readJsonBody, sanitizeText, sendJson } = require('../lib/http');

const MAX_BODY_BYTES = 16 * 1024;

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
      const notifications = await db.listNotificationsByUser(session.user.email);
      const unreadCount = notifications.filter((n) => !n.is_read).length;
      return sendJson(res, 200, {
        notifications,
        unreadCount
      });
    }

    if (req.method === 'PATCH') {
      let body;
      try {
        body = await readJsonBody(req, MAX_BODY_BYTES);
      } catch (err) {
        return sendJson(res, Number(err && err.statusCode) || 400, {
          error: (err && err.message) || 'Invalid JSON body.'
        });
      }

      if (body && body.markAllRead) {
        await db.markAllNotificationsRead(session.user.email);
      } else {
        const id = sanitizeText((body && body.id) || '', 120);
        if (!id) {
          return sendJson(res, 400, { error: 'Notification id or markAllRead: true is required.' });
        }
        const updated = await db.markNotificationRead(id, session.user.email);
        if (!updated) {
          return sendJson(res, 404, { error: 'Notification not found.' });
        }
      }

      const notifications = await db.listNotificationsByUser(session.user.email);
      const unreadCount = notifications.filter((n) => !n.is_read).length;
      return sendJson(res, 200, {
        ok: true,
        unreadCount,
        notifications
      });
    }

    res.setHeader('Allow', 'GET, PATCH');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, Number(err && err.statusCode) || 500, {
      error: (err && err.message) || 'Notification operation failed.'
    });
  }
};
