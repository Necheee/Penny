import express from 'express';
import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
import { sendOrderConfirmationEmail, sendAdminNewOrderAlert, sendCustomerBankInstructionsEmail, sendOrderStatusUpdateEmail } from '../utils/receiptEmail.js';
import { readJsonFile, writeJsonFile } from '../utils/persistentStorage.js';
import { getPool } from '../utils/cloudDb.js';
import { minorUnitsToDecimal, toMinorUnits } from '../utils/money.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { verifyToken } from '../utils/token.js';

dotenv.config();

const router = express.Router();

export function mapDbOrder(row) {
  const items = Array.isArray(row.order_items) ? row.order_items : [];

  return {
    id: row.id,
    userId: row.user_id || row.userId || null,
    reference: row.reference,
    customer: row.customer,
    email: row.email,
    phone: row.phone,
    state: row.state,
    city: row.city,
    address: row.address,
    shippingMethod: row.shipping_method,
    paymentMethod: row.payment_method,
    transferAccountName: row.transfer_account_name,
    paymentConfirmed: Boolean(row.payment_confirmed),
    itemsCount: parseInt(row.items_count) || 1,
    subtotal: minorUnitsToDecimal(toMinorUnits(row.subtotal || 0)),
    deliveryFee: minorUnitsToDecimal(toMinorUnits(row.delivery_fee || 0)),
    total: minorUnitsToDecimal(toMinorUnits(row.total || 0)),
    status: row.status,
    items: items.map(item => ({
      id: item.id,
      productId: item.product_id || null,
      ...(item.variant_id ? { variantId: item.variant_id } : {}),
      name: item.name,
      size: item.size,
      color: item.color,
      price: minorUnitsToDecimal(toMinorUnits(item.unit_price || 0)),
      quantity: Number(item.quantity || 1),
      image: item.image_url || '/images/products/linen-set-1.jpg',
    })),
    paidAt: row.paid_at,
    createdAt: row.created_at,
  };
}

export function validateOrderItem(item) {
  const quantity = Number.isInteger(item.quantity) && item.quantity > 0 ? item.quantity : 0;
  if (!item.productId || !item.size || !item.color || quantity === 0) {
    return 'Each order item must identify a product, size, color, and positive quantity.';
  }
  return null;
}

const relationalOrderSelect = `
  SELECT o.*,
    COALESCE(
      json_agg(
        json_build_object(
          'id', oi.id,
          'product_id', oi.product_id,
          'variant_id', oi.variant_id,
          'name', oi.name,
          'size', oi.size,
          'color', oi.color,
          'image_url', oi.image_url,
          'quantity', oi.quantity,
          'unit_price', oi.unit_price
        ) ORDER BY oi.id
      ) FILTER (WHERE oi.id IS NOT NULL),
      '[]'::json
    ) AS order_items
  FROM orders o
  LEFT JOIN order_items oi ON oi.order_id = o.id
`;

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const PAYSTACK_PUBLIC_KEY = process.env.PAYSTACK_PUBLIC_KEY || '';

const defaultOrders = [
  {
    id: 'PNY-892140',
    reference: 'ref_pny_892140',
    customer: 'Alex Balogun',
    email: 'alex.balogun@gmail.com',
    phone: '+234 803 456 7890',
    state: 'Lagos',
    city: 'Victoria Island',
    address: '14 Victoria Island Crescent, Apt 4B',
    shippingMethod: 'standard',
    paymentMethod: 'bank_transfer',
    paymentConfirmed: true,
    itemsCount: 2,
    subtotal: 92000,
    deliveryFee: 5000,
    total: 97000,
    status: 'Processing',
    paidAt: new Date(Date.now() - 3600000).toISOString(),
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    items: [
      {
        id: 'p-001',
        name: 'The Linen Two-Piece Set',
        size: 'L',
        color: 'Cream',
        price: 45000,
        quantity: 1,
        image: '/images/products/linen-set-1.jpg'
      },
      {
        id: 'p-002',
        name: 'Heavyweight Cotton Lounge Set',
        size: 'M',
        color: 'Charcoal',
        price: 52000,
        quantity: 1,
        image: '/images/products/lounge-set-1.jpg'
      }
    ]
  }
];

const defaultBankDetails = {
  bankName: 'Zenith Bank Plc',
  accountName: 'PENNY CLOTHING CO',
  accountNumber: '1018924560',
  instructions: 'Please transfer the exact total amount and use your Order Number as payment reference/narration. Once verified by store admin, your receipt and confirmation will be emailed.',
};

// Persistent stores backed by server/src/data/storage/
export let ordersStore = readJsonFile('orders.json', defaultOrders) || defaultOrders;
export let bankDetailsStore = readJsonFile('bankDetails.json', defaultBankDetails) || defaultBankDetails;

/**
 * GET /api/payments/config
 * Returns public configuration and official bank transfer details from Neon DB
 */
router.get('/config', async (req, res) => {
  let currentBankDetails = { ...bankDetailsStore };

  if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
    try {
      const pool = getPool();
      const dbRes = await pool.query('SELECT * FROM bank_config WHERE id = 1');
      if (dbRes.rows && dbRes.rows.length > 0) {
        const row = dbRes.rows[0];
        currentBankDetails = {
          bankName: row.bank_name || currentBankDetails.bankName,
          accountName: row.account_name || currentBankDetails.accountName,
          accountNumber: row.account_number || currentBankDetails.accountNumber,
          instructions: row.instructions || currentBankDetails.instructions,
        };
        bankDetailsStore = currentBankDetails;
        writeJsonFile('bankDetails.json', currentBankDetails);
      }
    } catch (dbErr) {
      console.warn('[PAYMENTS] Error querying bank_config from Neon DB:', dbErr.message);
    }
  }

  return res.status(200).json({
    success: true,
    publicKey: PAYSTACK_PUBLIC_KEY,
    currency: 'NGN',
    bankDetails: currentBankDetails,
    paystackEnabled: false,
  });
});

/**
 * PUT /api/payments/config/bank
 * Updates official bank transfer details in Neon PostgreSQL & memory
 */
router.put('/config/bank', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { bankName, accountName, accountNumber, instructions } = req.body;

    if (!bankName || !accountName || !accountNumber) {
      return res.status(400).json({
        success: false,
        message: 'Bank Name, Account Name, and Account Number are required.',
      });
    }

    const updated = {
      bankName: bankName.trim(),
      accountName: accountName.trim(),
      accountNumber: accountNumber.trim(),
      instructions: instructions ? instructions.trim() : (bankDetailsStore.instructions || ''),
    };

    if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
      try {
        const pool = getPool();
        await pool.query(`
          INSERT INTO bank_config (id, bank_name, account_name, account_number, instructions, updated_at)
          VALUES (1, $1, $2, $3, $4, CURRENT_TIMESTAMP)
          ON CONFLICT (id) DO UPDATE SET
            bank_name = EXCLUDED.bank_name,
            account_name = EXCLUDED.account_name,
            account_number = EXCLUDED.account_number,
            instructions = EXCLUDED.instructions,
            updated_at = CURRENT_TIMESTAMP
        `, [updated.bankName, updated.accountName, updated.accountNumber, updated.instructions]);
        console.log('[PAYMENTS] Successfully persisted official bank transfer details to Neon PostgreSQL!');
      } catch (dbErr) {
        console.warn('[PAYMENTS] Could not persist bank_config to Neon DB:', dbErr.message);
      }
    }

    bankDetailsStore = updated;
    writeJsonFile('bankDetails.json', updated);

    return res.status(200).json({
      success: true,
      message: 'Bank transfer information updated successfully.',
      bankDetails: updated,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to update bank details.',
    });
  }
});

/**
 * POST /api/payments/initialize
 * Initializes transaction reference and stores pending order details
 */
router.post('/initialize', async (req, res) => {
  try {
    const { email, amount, metadata, shippingDetails, cartItems } = req.body;

    if (!email || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Email and amount are required to initialize transaction.',
      });
    }

    const orderRef = `PNY-${Date.now().toString().slice(-6)}`;
    const paystackRef = `paystack_${orderRef}_${Math.random().toString(36).substring(2, 7)}`;
    const amountInKobo = Number(toMinorUnits(amount));

    // If real Paystack Secret Key is configured, initialize transaction via Paystack API
    const isRealPaystack = PAYSTACK_SECRET_KEY && !PAYSTACK_SECRET_KEY.includes('mock') && !PAYSTACK_SECRET_KEY.includes('your_');

    if (isRealPaystack) {
      try {
        const paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            amount: amountInKobo,
            reference: paystackRef,
            currency: 'NGN',
            metadata: {
              ...metadata,
              orderRef,
            },
          }),
        });

        const paystackData = await paystackResponse.json();

        if (paystackData.status && paystackData.data) {
          return res.status(200).json({
            success: true,
            authorizationUrl: paystackData.data.authorization_url,
            accessCode: paystackData.data.access_code,
            reference: paystackRef,
            orderRef,
          });
        }
      } catch (apiErr) {
        console.warn('Paystack live initialization failed, falling back to local runner:', apiErr.message);
      }
    }

    // Direct / Test mode response
    return res.status(200).json({
      success: true,
      reference: paystackRef,
      orderRef,
      publicKey: PAYSTACK_PUBLIC_KEY,
      amountInKobo,
      currency: 'NGN',
      message: 'Transaction initialized.',
    });
  } catch (error) {
    console.error('Payment initialization error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to initialize payment transaction.',
    });
  }
});

/**
 * POST /api/payments/verify
 * Registers placed order.
 * If bank_transfer: status is set to 'Awaiting Payment' and paymentConfirmed is false.
 * If card: status is set to 'Processing' and paymentConfirmed is true.
 */
router.post('/verify', async (req, res) => {
  try {
    const { reference, orderData } = req.body;

    if (!reference) {
      return res.status(400).json({
        success: false,
        message: 'Payment reference is required for verification.',
      });
    }

    const isBankTransfer = orderData?.paymentMethod === 'bank_transfer' || reference.startsWith('transfer_');

    let isVerified = false;
    let verifyJson = null;
    let paymentDetails = {
      reference,
      channel: isBankTransfer ? 'bank_transfer' : 'card',
      currency: 'NGN',
      status: isBankTransfer ? 'pending_confirmation' : 'success',
      paidAt: isBankTransfer ? null : new Date().toISOString(),
    };

    if (isBankTransfer) {
      // Bank transfers are acknowledged and stored in pending state
      isVerified = true;
    } else {
      const isRealPaystack = PAYSTACK_SECRET_KEY && !PAYSTACK_SECRET_KEY.includes('mock') && !PAYSTACK_SECRET_KEY.includes('your_');

      if (isRealPaystack) {
        try {
          const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
            headers: {
              Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
            },
          });
          verifyJson = await verifyRes.json();

          if (verifyJson.status && verifyJson.data?.status === 'success') {
            isVerified = true;
            paymentDetails = {
              ...paymentDetails,
              channel: verifyJson.data.channel || 'card',
              paidAt: verifyJson.data.paid_at || new Date().toISOString(),
              gatewayResponse: verifyJson.data.gateway_response,
            };
          }
        } catch (verErr) {
          console.warn('Paystack live verification call failed, evaluating test runner:', verErr.message);
        }
      } else {
        isVerified = true;
      }
    }

    if (!isVerified) {
      return res.status(400).json({
        success: false,
        message: 'Transaction verification could not be confirmed with payment provider.',
      });
    }

    // Register order in the system with unified order ID
    const orderId = (orderData?.orderRef && typeof orderData.orderRef === 'string' && orderData.orderRef.startsWith('PNY-'))
      ? orderData.orderRef
      : `PNY-${Math.floor(100000 + Math.random() * 900000)}`;
    
    const userId = orderData?.userId || null;
    
    const newOrder = {
      id: orderId,
      userId,
      reference,
      customer: `${orderData?.firstName || 'Valued'} ${orderData?.lastName || 'Client'}`.trim(),
      email: orderData?.email || '',
      phone: orderData?.phone || '',
      state: orderData?.state || 'Lagos',
      city: orderData?.city || 'Lagos',
      address: orderData?.address || '',
      shippingMethod: orderData?.shippingMethod || 'standard',
      paymentMethod: isBankTransfer ? 'bank_transfer' : 'paystack',
      transferAccountName: orderData?.transferAccountName || '',
      paymentConfirmed: !isBankTransfer,
      itemsCount: Array.isArray(orderData?.cartItems) ? orderData.cartItems.reduce((s, i) => s + (i.quantity || 1), 0) : 1,
      subtotal: minorUnitsToDecimal(toMinorUnits(orderData?.cartSubtotal)),
      deliveryFee: minorUnitsToDecimal(toMinorUnits(orderData?.shippingCost)),
      total: minorUnitsToDecimal(
        toMinorUnits(orderData?.cartSubtotal) + toMinorUnits(orderData?.shippingCost),
      ),
      status: isBankTransfer ? 'Awaiting Payment' : 'Processing',
      paidAt: paymentDetails.paidAt,
      createdAt: new Date().toISOString(),
      items: Array.isArray(orderData?.cartItems) ? orderData.cartItems.map(item => ({
        id: item.productId || item.id,
        productId: item.productId || item.id,
        variantId: item.variantId || null,
        name: item.name,
        size: item.selectedSize || item.size || 'M',
        color: item.selectedColor || item.color || 'Standard',
        price: minorUnitsToDecimal(toMinorUnits(item.price)),
        quantity: Number(item.quantity || 1),
        image: item.images?.primary || item.image || '/images/products/linen-set-1.jpg',
      })) : [],
    };

    // PostgreSQL order creation and stock deduction must be one transaction.
    if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [newOrder.reference]);

        const existing = await client.query(
          `SELECT * FROM orders
           WHERE id = $1 OR reference = $2
           ORDER BY created_at DESC
           LIMIT 1
           FOR UPDATE`,
          [newOrder.id, newOrder.reference],
        );
        if (existing.rows.length > 0) {
          await client.query('COMMIT');
          const existingOrderResult = await pool.query(
            `${relationalOrderSelect} WHERE o.id = $1 GROUP BY o.id`,
            [existing.rows[0].id],
          );
          const existingOrder = existingOrderResult.rows[0]
            ? mapDbOrder(existingOrderResult.rows[0])
            : mapDbOrder(existing.rows[0]);
          return res.status(200).json({
            success: true,
            message: 'Order was already registered.',
            order: existingOrder,
          });
        }

        let calculatedSubtotalMinor = 0n;

        for (const item of newOrder.items) {
          const validationError = validateOrderItem(item);
          if (validationError) {
            throw Object.assign(new Error(validationError), {
              statusCode: 400,
            });
          }
          const quantity = item.quantity;

          const variantResult = await client.query(
            `SELECT v.id, v.product_id, v.size, v.color_name, v.stock_quantity, p.price, p.name AS product_name
             FROM product_variants v
             JOIN products p ON p.id = v.product_id
             WHERE v.id = COALESCE($1, v.id)
               AND v.product_id = $2
               AND v.size = $3
               AND v.color_name = $4
             FOR UPDATE`,
            [item.variantId || null, item.productId, item.size, item.color],
          );
          if (variantResult.rows.length === 0) {
            throw Object.assign(new Error(`The selected variant for ${item.name || 'a product'} is no longer available.`), {
              statusCode: 409,
            });
          }

          const variant = variantResult.rows[0];
          if (item.variantId && item.variantId !== variant.id) {
            throw Object.assign(new Error(`The selected variant for ${item.name || 'a product'} is no longer available.`), {
              statusCode: 409,
            });
          }
          if (Number(variant.stock_quantity) < quantity) {
            throw Object.assign(new Error(`Insufficient stock for ${item.name || 'a product'} (${item.size}, ${item.color}).`), {
              statusCode: 409,
            });
          }

          await client.query(
            'UPDATE product_variants SET stock_quantity = stock_quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [quantity, variant.id],
          );
          await client.query(
            `INSERT INTO inventory_adjustments
              (id, variant_id, product_id, quantity_delta, reason, reference, actor_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [randomUUID(), variant.id, item.productId, -quantity, 'ORDER_PLACEMENT', newOrder.id, newOrder.userId],
          );
          item.variantId = variant.id;
          item.size = variant.size;
          item.color = variant.color_name;

          // Authoritative price calculation directly from database
          const itemPriceMinor = toMinorUnits(variant.price);
          item.price = minorUnitsToDecimal(itemPriceMinor);
          calculatedSubtotalMinor += itemPriceMinor * BigInt(quantity);
        }

        // Authoritative shipping & total calculation
        const isLagos = (newOrder.state || '').toLowerCase().includes('lagos');
        const isFreeShipping = calculatedSubtotalMinor >= 20000000n; // Free shipping for >= ₦200,000
        const calculatedDeliveryMinor = isFreeShipping ? 0n : (isLagos ? 350000n : 650000n);
        const calculatedTotalMinor = calculatedSubtotalMinor + calculatedDeliveryMinor;

        newOrder.subtotal = minorUnitsToDecimal(calculatedSubtotalMinor);
        newOrder.deliveryFee = minorUnitsToDecimal(calculatedDeliveryMinor);
        newOrder.total = minorUnitsToDecimal(calculatedTotalMinor);

        // If paying via Paystack in production, strictly verify amount in kobo and currency
        if (!isBankTransfer) {
          const isRealPaystack = PAYSTACK_SECRET_KEY && !PAYSTACK_SECRET_KEY.includes('mock') && !PAYSTACK_SECRET_KEY.includes('your_');
          if (isRealPaystack && verifyJson && verifyJson.data) {
            if (BigInt(verifyJson.data.amount) !== calculatedTotalMinor || verifyJson.data.currency !== 'NGN') {
              throw Object.assign(new Error('Paid transaction amount or currency does not match calculated order total.'), {
                statusCode: 400,
              });
            }
          }
        }

        await client.query(`
          INSERT INTO orders (id, reference, customer, email, phone, state, city, address, shipping_method, payment_method, transfer_account_name, payment_confirmed, items_count, subtotal, delivery_fee, total, status, items, paid_at, created_at, user_id)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
        `, [
          newOrder.id, newOrder.reference, newOrder.customer, newOrder.email, newOrder.phone,
          newOrder.state, newOrder.city, newOrder.address, newOrder.shippingMethod, newOrder.paymentMethod,
          newOrder.transferAccountName || '', newOrder.paymentConfirmed, newOrder.itemsCount,
          newOrder.subtotal, newOrder.deliveryFee, newOrder.total, newOrder.status,
          JSON.stringify([]), newOrder.paidAt, newOrder.createdAt, newOrder.userId
        ]);
        for (const item of newOrder.items) {
          await client.query(
            `INSERT INTO order_items
              (id, order_id, product_id, variant_id, name, size, color, image_url, quantity, unit_price)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              randomUUID(),
              newOrder.id,
              item.productId,
              item.variantId,
              item.name,
              item.size,
              item.color,
              item.image,
              item.quantity,
              item.price,
            ],
          );
        }
        await client.query('COMMIT');
        console.log(`[ORDERS] Order #${newOrder.id} and inventory successfully saved to PostgreSQL.`);

        // Dispatch background email notifications: Instant Admin Order Alert & Customer Acknowledgement
        sendAdminNewOrderAlert(newOrder).catch(err => console.warn('[ORDERS] Admin alert notice:', err.message));
        if (!isBankTransfer) {
          sendOrderConfirmationEmail(newOrder).catch(err => console.warn('[ORDERS] Customer receipt notice:', err.message));
        } else {
          sendCustomerBankInstructionsEmail(newOrder, bankDetailsStore).catch(err => console.warn('[ORDERS] Customer bank instructions notice:', err.message));
        }

        return res.status(200).json({
          success: true,
          message: isBankTransfer
            ? 'Order registered successfully, awaiting bank transfer confirmation.'
            : 'Payment verified and order confirmed successfully.',
          order: newOrder,
        });
      } catch (dbErr) {
        await client.query('ROLLBACK');
        if (dbErr.statusCode) {
          return res.status(dbErr.statusCode).json({ success: false, message: dbErr.message });
        }
        console.error('[ORDERS] Transaction failed; order and inventory were rolled back:', dbErr.message);
        return res.status(503).json({
          success: false,
          message: 'Order could not be completed because inventory is temporarily unavailable.',
        });
      } finally {
        client.release();
      }
    }

    // 2. Persist to local JSON file & memory store
    const existingIndex = ordersStore.findIndex(o => o.id === newOrder.id);
    if (existingIndex >= 0) {
      ordersStore[existingIndex] = newOrder;
    } else {
      ordersStore.unshift(newOrder);
    }
    writeJsonFile('orders.json', ordersStore);

    // Dispatch background email notifications: Instant Admin Order Alert & Customer Acknowledgement
    sendAdminNewOrderAlert(newOrder).catch(err => console.warn('[ORDERS] Admin alert notice:', err.message));
    if (!isBankTransfer) {
      sendOrderConfirmationEmail(newOrder).catch(err => console.warn('[ORDERS] Customer receipt notice:', err.message));
    } else {
      sendCustomerBankInstructionsEmail(newOrder, bankDetailsStore).catch(err => console.warn('[ORDERS] Customer bank instructions notice:', err.message));
    }

    return res.status(200).json({
      success: true,
      message: isBankTransfer 
        ? 'Order registered successfully, awaiting bank transfer confirmation.' 
        : 'Payment verified and order confirmed successfully.',
      order: newOrder,
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify transaction and confirm order.',
    });
  }
});

/**
 * PATCH /api/payments/orders/:id/status
 * Updates the fulfillment status of an order in Neon DB or local development storage
 */
router.patch('/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const allowedStatuses = new Set([
    'Awaiting Payment',
    'Processing',
    'Shipped',
    'Delivered',
    'Cancelled',
  ]);

  if (!allowedStatuses.has(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order status.',
    });
  }

  let order = ordersStore.find(o => o.id === id);

  // 1. Update in Neon Cloud DB
  try {
    if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
      const pool = getPool();
      const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const currentResult = await client.query(
            'SELECT status FROM orders WHERE id = $1 FOR UPDATE',
            [id],
          );
          if (currentResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
              success: false,
              message: 'Order not found.',
            });
          }

          const currentStatus = currentResult.rows[0].status;
          const cancellationResult = status === 'Cancelled'
            ? await client.query(
              `SELECT 1
               FROM inventory_adjustments
               WHERE reason = 'ORDER_CANCELLATION' AND reference = $1
               LIMIT 1`,
              [id],
            )
            : { rows: [] };

          if (
            status === 'Cancelled'
            && currentStatus !== 'Cancelled'
            && cancellationResult.rows.length === 0
          ) {
            const itemResult = await client.query(
              `SELECT product_id, variant_id, size, color, quantity
               FROM order_items
               WHERE order_id = $1
               FOR UPDATE`,
              [id],
            );

            for (const item of itemResult.rows) {
              const variantId = item.variant_id;
              if (!variantId) {
                throw Object.assign(new Error(
                  `Cannot restore inventory for order item ${item.product_id || '(unknown product)'} without its original variant.`,
                ), { statusCode: 409 });
              }

              const restored = await client.query(
                `UPDATE product_variants
                 SET stock_quantity = stock_quantity + $1, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2
                 RETURNING product_id, stock_quantity`,
                [item.quantity, variantId],
              );
              if (restored.rows.length === 0) {
                throw Object.assign(new Error('The order item variant no longer exists.'), {
                  statusCode: 409,
                });
              }

              await client.query(
                `INSERT INTO inventory_adjustments
                  (id, variant_id, product_id, quantity_delta, reason, reference, actor_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                  randomUUID(),
                  variantId,
                  restored.rows[0].product_id,
                  item.quantity,
                  'ORDER_CANCELLATION',
                  id,
                  req.user?.id || null,
                ],
              );
            }
          }

          await client.query('UPDATE orders SET status = $1 WHERE id = $2', [status, id]);
          await client.query('COMMIT');
        } catch (transactionError) {
          await client.query('ROLLBACK');
          if (transactionError.statusCode) {
            return res.status(transactionError.statusCode).json({
              success: false,
              message: transactionError.message,
            });
          }
          throw transactionError;
        } finally {
          client.release();
        }
        const dbRes = await pool.query(`${relationalOrderSelect} WHERE o.id = $1 GROUP BY o.id`, [id]);
        order = dbRes.rows[0] ? mapDbOrder(dbRes.rows[0]) : null;
        let emailResult = { success: false };
        if (order) {
          emailResult = await sendOrderStatusUpdateEmail(order, status).catch(err => {
            console.warn('[ORDERS] Background status email dispatch failed:', err.message);
            return { success: false, error: err.message };
          });
        }
        return res.status(200).json({
          success: true,
          emailSent: Boolean(emailResult?.success),
          emailError: emailResult?.error || null,
          message: `Order status updated to ${status}.`,
          order,
        });
    }
  } catch (e) {
    console.error('[ORDERS] Could not update status in Neon PostgreSQL:', e);
    return res.status(503).json({
      success: false,
      message: 'Order status could not be updated because the database is unavailable.',
    });
  }

  // 2. Update local store
  if (order) {
    order.status = status;
    writeJsonFile('orders.json', ordersStore);
    sendOrderStatusUpdateEmail(order, status).catch(err => {
      console.warn('[ORDERS] Background status email dispatch failed:', err.message);
    });
  }

  return res.status(200).json({
    success: true,
    message: `Order status updated to ${status}.`,
    order,
  });
});

/**
 * POST /api/payments/orders/:id/confirm-payment
 * Confirms bank transfer receipt for an order in Neon DB and dispatches confirmation receipt email to the customer
 */
router.post('/orders/:id/confirm-payment', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    let order = ordersStore.find(o => o.id === id);

    const paidAt = new Date().toISOString();

    // 1. Update in Neon Cloud DB
    try {
      if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
        const pool = getPool();
        await pool.query(
          'UPDATE orders SET payment_confirmed = true, status = $1, paid_at = $2 WHERE id = $3',
          ['Processing', paidAt, id]
        );
        const dbRes = await pool.query(`${relationalOrderSelect} WHERE o.id = $1 GROUP BY o.id`, [id]);
        order = dbRes.rows[0] ? mapDbOrder(dbRes.rows[0]) : null;
        if (!order) {
          return res.status(404).json({
            success: false,
            message: 'Order not found.',
          });
        }
        const emailResult = await sendOrderConfirmationEmail(order).catch(err => {
          console.warn('[ORDERS] Background email sending failed:', err.message);
          return { success: false, error: err.message };
        });
        return res.status(200).json({
          success: true,
          emailSent: Boolean(emailResult?.success),
          emailError: emailResult?.error || null,
          message: emailResult?.success
            ? 'Bank transfer confirmed successfully and receipt email sent to customer.'
            : 'Bank transfer confirmed successfully, though receipt email could not be delivered.',
          order,
        });
      }
    } catch (e) {
      console.error('[ORDERS] Could not confirm payment in Neon PostgreSQL:', e);
      return res.status(503).json({
        success: false,
        message: 'Payment confirmation could not be saved because the database is unavailable.',
      });
    }

    if (order) {
      order.paymentConfirmed = true;
      order.status = 'Processing';
      order.paidAt = paidAt;
      writeJsonFile('orders.json', ordersStore);
    } else {
      order = { id, paymentConfirmed: true, status: 'Processing', paidAt };
    }

    // Trigger transactional digital receipt and confirmation email asynchronously in background
    sendOrderConfirmationEmail(order).catch(err => {
      console.warn('[ORDERS] Background email sending failed:', err.message);
    });

    return res.status(200).json({
      success: true,
      message: 'Bank transfer confirmed successfully and receipt email sent to customer.',
      order,
    });
  } catch (error) {
    console.error('Failed to confirm payment and dispatch email:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while confirming payment.',
    });
  }
});

/**
 * GET /api/payments/my-orders
 * Retrieve orders belonging strictly to the verified customer.
 * Unauthenticated guests must provide both their email and exact order reference.
 */
router.get('/my-orders', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    let authUser = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      authUser = verifyToken(authHeader.split(' ')[1]);
    }

    const email = (req.query.email || authUser?.email || '').trim().toLowerCase();
    const userId = (req.query.userId || authUser?.id || '').trim();
    const orderId = (req.query.orderId || req.query.reference || '').trim();

    // Prevent open enumeration of customer orders
    if (!authUser && (!email || !orderId)) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Guests must supply both email and order reference.',
      });
    }

    let matchedOrders = [];

    if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
      try {
        const pool = getPool();
        let queryText = '';
        let queryParams = [];

        if (authUser && authUser.role === 'admin') {
          // Admin can query by userId, email, or view all
          queryText = `
            ${relationalOrderSelect}
            WHERE ($1 != '' AND o.user_id = $1)
               OR ($2 != '' AND LOWER(o.email) = LOWER($2))
               OR ($1 = '' AND $2 = '')
            GROUP BY o.id
            ORDER BY o.created_at DESC
          `;
          queryParams = [userId, email];
        } else if (authUser) {
          // Authenticated customer can strictly only access their own orders
          queryText = `
            ${relationalOrderSelect}
            WHERE o.user_id = $1
               OR (o.email IS NOT NULL AND LOWER(o.email) = LOWER($2))
            GROUP BY o.id
            ORDER BY o.created_at DESC
          `;
          queryParams = [authUser.id, authUser.email];
        } else {
          // Unauthenticated guest must match both email and exact order ID or reference
          queryText = `
            ${relationalOrderSelect}
            WHERE LOWER(o.email) = LOWER($1)
              AND (o.id = $2 OR o.reference = $2)
            GROUP BY o.id
            ORDER BY o.created_at DESC
          `;
          queryParams = [email, orderId];
        }

        const dbRes = await pool.query(queryText, queryParams);
        if (dbRes.rows && dbRes.rows.length > 0) {
          matchedOrders = dbRes.rows.map(mapDbOrder);
        }
      } catch (dbErr) {
        console.error('[ORDERS] my-orders query error from DB:', dbErr);
        return res.status(503).json({
          success: false,
          message: 'Orders could not be retrieved because the database is unavailable.',
        });
      }
      return res.status(200).json({
        success: true,
        count: matchedOrders.length,
        data: matchedOrders,
      });
    }

    if (matchedOrders.length === 0) {
      matchedOrders = ordersStore.filter(o => {
        if (authUser && authUser.role === 'admin') return true;
        if (userId && o.userId === userId) return true;
        if (email && (o.email || '').toLowerCase() === email && (!orderId || o.id === orderId || o.reference === orderId)) return true;
        return false;
      });
    }

    return res.status(200).json({
      success: true,
      count: matchedOrders.length,
      data: matchedOrders,
    });
  } catch (err) {
    console.error('[ORDERS] my-orders endpoint error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve user orders.',
    });
  }
});

/**
 * GET /api/payments/orders
 * Returns registered orders from Neon PostgreSQL Cloud DB for authenticated administrators
 */
router.get('/orders', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
      const pool = getPool();
      const dbRes = await pool.query(`
        ${relationalOrderSelect}
        GROUP BY o.id
        ORDER BY o.created_at DESC
      `);
      if (dbRes.rows && dbRes.rows.length > 0) {
        const mappedOrders = dbRes.rows.map(mapDbOrder);
        return res.status(200).json({
          success: true,
          count: mappedOrders.length,
          data: mappedOrders,
        });
      }
      return res.status(200).json({
        success: true,
        count: 0,
        data: [],
      });
    }
  } catch (dbErr) {
    console.error('[ORDERS] Could not query Neon PostgreSQL:', dbErr);
    return res.status(503).json({
      success: false,
      message: 'Orders could not be retrieved because the database is unavailable.',
    });
  }

  return res.status(200).json({
    success: true,
    count: ordersStore.length,
    data: ordersStore,
  });
});

/**
 * DELETE /api/payments/orders/:id
 * Deletes an order from storage and database (Admin or verified order owner only)
 */
router.delete('/orders/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const caller = req.user;

    // If caller is not admin, verify they own this order
    if (caller.role !== 'admin') {
      let isOwner = false;
      if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
        const pool = getPool();
        const checkRes = await pool.query('SELECT user_id, email FROM orders WHERE id = $1', [id]);
        if (checkRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Order not found.' });
        }
        const orderRow = checkRes.rows[0];
        if (orderRow.user_id === caller.id || (orderRow.email && orderRow.email.toLowerCase() === caller.email.toLowerCase())) {
          isOwner = true;
        }
      } else {
        const localOrder = ordersStore.find(o => o.id === id);
        if (!localOrder) {
          return res.status(404).json({ success: false, message: 'Order not found.' });
        }
        if (localOrder.userId === caller.id || (localOrder.email && localOrder.email.toLowerCase() === caller.email.toLowerCase())) {
          isOwner = true;
        }
      }

      if (!isOwner) {
        return res.status(403).json({
          success: false,
          message: 'Access forbidden. You may only delete your own orders.',
        });
      }
    }

    ordersStore = ordersStore.filter(o => o.id !== id);
    writeJsonFile('orders.json', ordersStore);

    try {
      if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
        const pool = getPool();
        await pool.query('DELETE FROM orders WHERE id = $1', [id]);
        return res.status(200).json({
          success: true,
          message: `Order #${id} deleted successfully.`,
        });
      }
    } catch (e) {
      console.error('[ORDERS] DB delete failed:', e);
      return res.status(503).json({
        success: false,
        message: 'Order could not be deleted because the database is unavailable.',
      });
    }

    return res.status(200).json({
      success: true,
      message: `Order #${id} deleted successfully.`,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to delete order.',
    });
  }
});

export default router;

