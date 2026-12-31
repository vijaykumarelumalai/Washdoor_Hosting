// src/components/GstUpdateModal.tsx
// Focused, mobile-responsive GST Update dialog

import React, { useState, useEffect } from 'react';

interface GstUpdateModalProps {
  isOpen: boolean;
  order: any;
  currencySymbol?: string;
  onClose: () => void;
  onSaveGst: (updatedOrder: any) => void;
}

const GST_RATES = [0, 5, 12, 18];
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export default function GstUpdateModal({
  isOpen,
  order,
  currencySymbol = '₹',
  onClose,
  onSaveGst,
}: GstUpdateModalProps) {
  const [selectedRate, setSelectedRate] = useState<number>(5);
  const [gstin, setGstin] = useState<string>('');
  const [sendGstInvoice, setSendGstInvoice] = useState<boolean>(true);

  useEffect(() => {
    if (!isOpen || !order) return;
    const isExempt = Boolean(order.tax_exemption);
    const rawRate =
      order.gst_rate !== undefined && order.gst_rate !== null
        ? Number(order.gst_rate)
        : isExempt
        ? 0
        : 5;
    setSelectedRate(GST_RATES.includes(rawRate) ? rawRate : 5);
    setGstin(String(order.gstin || order.customer_gstin || order.customer?.gst_number || '').toUpperCase());
    setSendGstInvoice(order.send_gst_invoice !== undefined ? Boolean(order.send_gst_invoice) : true);
  }, [isOpen, order]);

  if (!isOpen || !order) return null;

  const orderNum = order.order_number || order.order_id || order.work_number || 'ORDER';
  const custName = order.customer_name || order.customer?.customer_name || 'Walk-in Customer';
  const rawTotal = Number(order.total_amount || order.grand_total || order.bill_amount || order.amount || 0);
  const initialRate =
    order.gst_rate !== undefined && order.gst_rate !== null
      ? Number(order.gst_rate)
      : order.tax_exemption
      ? 0
      : 5;

  // Derive base subtotal cleanly so switching GST rates recalculates accurately
  const baseSubtotal =
    order.subtotal !== undefined && order.subtotal !== null && Number(order.subtotal) > 0
      ? Number(order.subtotal)
      : initialRate > 0
      ? Number((rawTotal / (1 + initialRate / 100)).toFixed(2))
      : rawTotal;

  const calcGstAmount = (rate: number) => Number(((baseSubtotal * rate) / 100).toFixed(2));
  const selectedGstAmount = calcGstAmount(selectedRate);
  const newGrandTotal = Number((baseSubtotal + selectedGstAmount).toFixed(2));
  const isGstinValid = GSTIN_REGEX.test(gstin.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const advancePaid = Number(order.advance_paid || 0);
    onSaveGst({
      ...order,
      subtotal: baseSubtotal,
      gst_rate: selectedRate,
      gst_amount: selectedGstAmount,
      tax_amount: selectedGstAmount,
      include_gst: selectedRate > 0,
      tax_exemption: selectedRate === 0,
      gstin: gstin.trim(),
      customer_gstin: gstin.trim(),
      send_gst_invoice: sendGstInvoice,
      total_amount: newGrandTotal,
      grand_total: newGrandTotal,
      balance_due: Math.max(0, Number((newGrandTotal - advancePaid).toFixed(2))),
    });
    onClose();
  };

  return (
    <div className="pos-held-modal-backdrop" onClick={onClose}>
      <div
        className="pos-dialog-modal pos-gst-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`GST Update - ${orderNum}`}
      >
        {/* Header */}
        <div className="pos-dialog-header" style={{ marginBottom: '14px' }}>
          <div className="pos-dialog-title" style={{ gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '16px' }}>🧾</span>
            <span>GST Update • {orderNum}</span>
            <span className="pos-gst-order-pill">{orderNum}</span>
          </div>
          <button
            type="button"
            className="pos-dialog-close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="pos-weight-form">
          {/* Customer & Bill Strip */}
          <div className="pos-gst-customer-strip">
            <span className="pos-gst-cust-name">{custName}</span>
            <span className="pos-gst-bill-total">
              Bill Total: <strong>{currencySymbol}{newGrandTotal.toFixed(2)}</strong>
            </span>
          </div>

          {/* Select GST Rate * */}
          <div>
            <label className="pos-qe-field-label">
              Select GST Rate <span className="pos-qe-req">*</span>
            </label>
            <div className="pos-gst-rate-grid">
              {GST_RATES.map((rate) => {
                const isActive = selectedRate === rate;
                const amt = calcGstAmount(rate);
                return (
                  <button
                    key={rate}
                    type="button"
                    className={`pos-gst-rate-card ${isActive ? 'active' : ''}`}
                    onClick={() => setSelectedRate(rate)}
                  >
                    {isActive && <span className="pos-gst-check">✓</span>}
                    <span>
                      {rate === 0
                        ? '0% • Exempt'
                        : `${rate}% • ${currencySymbol}${amt.toFixed(2)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customer GSTIN (Optional) */}
          <div>
            <label className="pos-qe-field-label" htmlFor="gst-modal-gstin">
              Customer GSTIN (Optional)
            </label>
            <div className="pos-gst-gstin-row">
              <input
                id="gst-modal-gstin"
                type="text"
                maxLength={15}
                className="pos-qe-input"
                placeholder="Enter Customer GSTIN (optional)"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
              />
              {isGstinValid && (
                <span className="pos-gst-verified-badge">
                  <span>✓</span>
                  <span>Verified</span>
                </span>
              )}
            </div>
          </div>

          {/* Live Calculation Strip */}
          <div className="pos-gst-calc-strip">
            <span>
              Base: <strong>{currencySymbol}{baseSubtotal.toFixed(2)}</strong>
            </span>
            <span style={{ opacity: 0.5 }}>+</span>
            <span>
              GST ({selectedRate}%): <strong>{currencySymbol}{selectedGstAmount.toFixed(2)}</strong>
            </span>
            <span style={{ opacity: 0.5 }}>=</span>
            <span>
              Total: <strong>{currencySymbol}{newGrandTotal.toFixed(2)}</strong>
            </span>
          </div>

          {/* Send GST Invoice Checkbox */}
          <label className="pos-pay-receipt-check">
            <input
              type="checkbox"
              checked={sendGstInvoice}
              onChange={(e) => setSendGstInvoice(e.target.checked)}
            />
            <span>Send GST Invoice to Customer</span>
          </label>

          {/* Footer */}
          <div className="pos-gst-footer">
            <button type="button" className="pos-dialog-cancel-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pos-dialog-confirm-btn">
              Save GST
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
