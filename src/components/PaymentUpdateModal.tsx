// src/components/PaymentUpdateModal.tsx
// High-fidelity, mobile-responsive Update Payment dialog

import React, { useState, useEffect, useRef } from 'react';

interface PaymentUpdateModalProps {
  isOpen: boolean;
  order: any;
  currencySymbol?: string;
  onClose: () => void;
  onSavePayment: (updatedOrder: any) => void;
}

const PAYMENT_METHODS = [
  { id: 'Cash', label: 'Cash', icon: '💵' },
  { id: 'UPI', label: 'UPI', icon: '📲' },
  { id: 'Card', label: 'Card', icon: '💳' },
  { id: 'Net Banking', label: 'Net Banking', icon: '🏦' },
];

export default function PaymentUpdateModal({
  isOpen,
  order,
  currencySymbol = '₹',
  onClose,
  onSavePayment,
}: PaymentUpdateModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [paymentStatus, setPaymentStatus] = useState<string>('Unpaid');
  const [paidAmount, setPaidAmount] = useState<string>('0');
  const [markFullyPaid, setMarkFullyPaid] = useState<boolean>(false);
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [sendDigitalReceipt, setSendDigitalReceipt] = useState<boolean>(true);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  const totalAmount = Number(
    order?.total_amount || order?.grand_total || order?.bill_amount || order?.amount || 0
  );

  useEffect(() => {
    if (!isOpen || !order) return;

    const rawMethod = String(order.payment_method || order.payment?.mode || 'Cash');
    const lowerM = rawMethod.toLowerCase();
    if (lowerM.includes('upi')) setPaymentMethod('UPI');
    else if (lowerM.includes('card')) setPaymentMethod('Card');
    else if (lowerM.includes('net') || lowerM.includes('bank')) setPaymentMethod('Net Banking');
    else setPaymentMethod('Cash');

    const rawAdvance = Number(order.advance_paid ?? order.payment?.advance ?? 0);
    const rawStatus = String(
      order.payment_status ||
        order.payment?.status ||
        (totalAmount > 0 && rawAdvance >= totalAmount
          ? 'Paid'
          : rawAdvance > 0
          ? 'Partially Paid'
          : 'Unpaid')
    );

    const isPaid =
      rawStatus.toLowerCase().includes('paid') &&
      !rawStatus.toLowerCase().includes('partial') &&
      !rawStatus.toLowerCase().includes('unpaid');
    const isPartial = rawStatus.toLowerCase().includes('partial');

    setPaymentStatus(isPaid ? 'Paid' : isPartial ? 'Partially Paid' : 'Unpaid');
    setMarkFullyPaid(isPaid);
    setPaidAmount(
      isPaid && rawAdvance === 0 ? totalAmount.toFixed(2) : rawAdvance.toFixed(2)
    );
    setPaymentReference(order.payment_reference || '');
    setSendDigitalReceipt(true);

    const timer = setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, order, totalAmount]);

  if (!isOpen || !order) return null;

  const orderNum = order.order_number || order.order_id || order.work_number || 'ORDER';
  const custName = order.customer_name || order.customer?.customer_name || 'Walk-in Customer';
  const phone = order.formatted_mobile || order.mobile_number || order.customer?.mobile_number || '—';
  const address = order.address || order.delivery_address || order.customer?.address || 'Counter Walk-In';
  const orderTypeLabel = String(order.order_type || '').toLowerCase().includes('call')
    ? 'On-Call Pickup'
    : 'Counter Intake';
  const capturedDateStr =
    order.captured_date ||
    (order.created_at
      ? new Date(order.created_at).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '');
  const capturedTimeStr =
    order.captured_time ||
    (order.created_at
      ? new Date(order.created_at).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '');

  const numericPaid = Math.max(0, Number(paidAmount) || 0);
  const balanceDue = Math.max(0, totalAmount - numericPaid);

  const badgeTone =
    paymentStatus === 'Paid'
      ? 'paid'
      : paymentStatus === 'Partially Paid'
      ? 'partial'
      : 'unpaid';

  const handleToggleFullyPaid = (checked: boolean) => {
    setMarkFullyPaid(checked);
    if (checked) {
      setPaidAmount(totalAmount.toFixed(2));
      setPaymentStatus('Paid');
    } else {
      setPaymentStatus(
        numericPaid > 0 && numericPaid < totalAmount ? 'Partially Paid' : 'Unpaid'
      );
    }
  };

  const handlePaidAmountChange = (val: string) => {
    setPaidAmount(val);
    const num = Math.max(0, Number(val) || 0);
    if (totalAmount > 0 && num >= totalAmount) {
      setMarkFullyPaid(true);
      setPaymentStatus('Paid');
    } else if (num > 0) {
      setMarkFullyPaid(false);
      setPaymentStatus('Partially Paid');
    } else {
      setMarkFullyPaid(false);
      setPaymentStatus('Unpaid');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalPaid = markFullyPaid ? totalAmount : numericPaid;
    const finalStatus = markFullyPaid
      ? 'Paid'
      : finalPaid > 0 && finalPaid < totalAmount
      ? 'Partially Paid'
      : paymentStatus;

    onSavePayment({
      ...order,
      payment_method: paymentMethod,
      payment_status: finalStatus,
      advance_paid: finalPaid,
      balance_due: Math.max(0, totalAmount - finalPaid),
      payment_reference: paymentReference.trim(),
      send_digital_receipt: sendDigitalReceipt,
      payment_received_at:
        finalPaid > 0 ? new Date().toISOString() : order.payment_received_at || null,
    });
    onClose();
  };

  return (
    <div className="pos-held-modal-backdrop" onClick={onClose}>
      <div
        className="pos-dialog-modal pos-payment-v2-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Update Payment - ${orderNum}`}
      >
        {/* Header */}
        <div className="pos-dialog-header" style={{ marginBottom: '12px' }}>
          <div className="pos-dialog-title" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '16px' }}>💳</span>
            <span>Update Payment — {orderNum}</span>
            <span className={`pos-pay-status-badge ${badgeTone}`}>
              {paymentStatus} • {currencySymbol}
              {(paymentStatus === 'Paid' ? totalAmount : balanceDue).toFixed(2)}
            </span>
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

        <form onSubmit={handleSubmit} className="pos-pay-v2-form">
          <div className="pos-pay-v2-scroll">
            {/* Order Summary Card */}
            <div className="pos-dialog-order-card" style={{ marginBottom: 0 }}>
              <div className="pos-dialog-order-num">
                {orderNum} • {custName}
              </div>
              <div className="pos-dialog-order-addr" style={{ marginTop: '4px' }}>
                📞 {phone} &nbsp;|&nbsp; 📍 {address}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
                <span className="pos-pay-intake-chip">{orderTypeLabel}</span>
                {(capturedDateStr || capturedTimeStr) && (
                  <span className="pos-qe-sub-info">
                    • {[capturedDateStr, capturedTimeStr].filter(Boolean).join(', ')}
                  </span>
                )}
              </div>
            </div>

            {/* 3-Column Financial Summary Strip */}
            <div className="pos-pay-summary-strip">
              <div className="pos-pay-summary-cell">
                <span className="pos-pay-sum-label">Total Bill</span>
                <strong className="pos-pay-sum-val">
                  {currencySymbol}
                  {totalAmount.toFixed(2)}
                </strong>
              </div>
              <div className="pos-pay-summary-cell">
                <span className="pos-pay-sum-label">Amount Paid</span>
                <strong className="pos-pay-sum-val">
                  {currencySymbol}
                  {numericPaid.toFixed(2)}
                </strong>
              </div>
              <div className="pos-pay-summary-cell">
                <span className="pos-pay-sum-label">Balance Due</span>
                <strong className={`pos-pay-sum-val ${balanceDue > 0 ? 'due-red' : 'due-green'}`}>
                  {currencySymbol}
                  {balanceDue.toFixed(2)}
                </strong>
              </div>
            </div>

            {/* Select Payment Method * */}
            <div>
              <label className="pos-qe-field-label">
                Select Payment Method <span className="pos-qe-req">*</span>
              </label>
              <div className="pos-pay-method-grid">
                {PAYMENT_METHODS.map((m) => {
                  const isActive = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`pos-pay-method-card ${isActive ? 'active' : ''}`}
                      onClick={() => setPaymentMethod(m.id)}
                    >
                      {isActive && <span className="pos-pay-method-check">✓</span>}
                      <span className="pos-pay-method-icon">{m.icon}</span>
                      <span className="pos-pay-method-name">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paid Amount & Payment Status */}
            <div className="pos-qe-driver-controls-grid">
              <div>
                <label className="pos-qe-field-label" htmlFor="pay-v2-amount">
                  Paid Amount ({currencySymbol}) <span className="pos-qe-req">*</span>
                </label>
                <div className="pos-pay-currency-input-wrap">
                  <span className="pos-pay-currency-prefix">{currencySymbol}</span>
                  <input
                    ref={amountInputRef}
                    id="pay-v2-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    className="pos-pay-currency-input"
                    value={paidAmount}
                    onChange={(e) => handlePaidAmountChange(e.target.value)}
                  />
                </div>
                <div className="pos-qe-sub-info" style={{ marginTop: '3px' }}>
                  Due: {currencySymbol}
                  {balanceDue.toFixed(2)}
                </div>
              </div>

              <div>
                <label className="pos-qe-field-label" htmlFor="pay-v2-status">
                  Payment Status <span className="pos-qe-req">*</span>
                </label>
                <select
                  id="pay-v2-status"
                  className="pos-qe-input"
                  style={{ height: '38px' }}
                  value={paymentStatus}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPaymentStatus(next);
                    if (next === 'Paid') {
                      setMarkFullyPaid(true);
                      setPaidAmount(totalAmount.toFixed(2));
                    } else {
                      setMarkFullyPaid(false);
                      if (next === 'Unpaid') setPaidAmount('0.00');
                    }
                  }}
                >
                  <option value="Paid">● Paid</option>
                  <option value="Partially Paid">● Partially Paid</option>
                  <option value="Unpaid">● Unpaid</option>
                </select>
              </div>
            </div>

            {/* Mark as Fully Paid Toggle */}
            <label className="pos-qe-toggle-row" style={{ alignItems: 'flex-start' }}>
              <input
                type="checkbox"
                checked={markFullyPaid}
                onChange={(e) => handleToggleFullyPaid(e.target.checked)}
                className="pos-qe-toggle-input"
              />
              <span className="pos-qe-toggle-slider" style={{ marginTop: '2px' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <span className="pos-qe-toggle-text" style={{ fontWeight: 700 }}>
                  Mark as Fully Paid
                </span>
                <span className="pos-qe-sub-info">
                  Clears remaining balance of {currencySymbol}
                  {balanceDue.toFixed(2)}
                </span>
              </div>
            </label>

            {/* Transaction / Reference Details */}
            <div>
              <label className="pos-qe-field-label" htmlFor="pay-v2-ref">
                Transaction / Reference Details
              </label>
              <div className="pos-qe-sub-info" style={{ marginBottom: '5px' }}>
                Enter UPI Txn ID, Card Approval Code, or Receipt #
              </div>
              <input
                id="pay-v2-ref"
                type="text"
                className="pos-qe-input"
                placeholder="e.g. TXN-9876543210-CARD"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
              />
            </div>

            {/* Digital Receipt & Customer Notification */}
            <div>
              <div className="pos-qe-field-label" style={{ marginBottom: '5px' }}>
                Digital Receipt &amp; Customer Notification
              </div>
              <label className="pos-pay-receipt-check">
                <input
                  type="checkbox"
                  checked={sendDigitalReceipt}
                  onChange={(e) => setSendDigitalReceipt(e.target.checked)}
                />
                <span>
                  Send digital receipt via WhatsApp &amp; SMS to {phone}
                </span>
              </label>
            </div>
          </div>

          {/* Footer */}
          <div className="pos-pay-v2-footer">
            <button type="button" className="pos-dialog-cancel-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pos-dialog-confirm-btn">
              ✓ Confirm &amp; Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
