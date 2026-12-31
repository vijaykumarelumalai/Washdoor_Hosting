// src/components/WeightUpdateModal.tsx
// Minimalistic, user-friendly Weight Update dialog

import React, { useState, useEffect, useRef } from 'react';

interface WeightUpdateModalProps {
  isOpen: boolean;
  order: any;
  onClose: () => void;
  onSaveWeight: (updatedOrder: any) => void;
}

export default function WeightUpdateModal({
  isOpen,
  order,
  onClose,
  onSaveWeight,
}: WeightUpdateModalProps) {
  const [weightKg, setWeightKg] = useState<string>('');
  const [bagRemarks, setBagRemarks] = useState<string>('');
  const [error, setError] = useState<string>('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !order) return;
    const raw =
      order.weight_kg !== undefined && order.weight_kg !== null && order.weight_kg !== ''
        ? String(order.weight_kg)
        : order.product_weight
        ? String(order.product_weight)
        : '';
    setWeightKg(raw && Number(raw) > 0 ? Number(raw).toFixed(2) : '');
    setBagRemarks(order.bag_count_remarks || order.weight_remarks || '');
    setError('');
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, order]);

  if (!isOpen || !order) return null;

  const orderNum = order.order_number || order.order_id || order.work_number || 'ORDER';
  const custName = order.customer_name || order.customer?.customer_name || 'Walk-in Customer';
  const phone = order.formatted_mobile || order.mobile_number || order.customer?.mobile_number || '';

  const numericWeight = Math.max(0, Number(weightKg) || 0);

  const adjustWeight = (delta: number) => {
    const next = Math.max(0, Number((numericWeight + delta).toFixed(2)));
    setWeightKg(next > 0 ? next.toFixed(2) : '');
    if (next > 0) setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(weightKg);
    if (!weightKg || Number.isNaN(numeric) || numeric <= 0) {
      setError('Please enter a valid weight greater than 0 kg.');
      inputRef.current?.focus();
      return;
    }
    onSaveWeight({
      ...order,
      weight_kg: numeric,
      product_weight: numeric,
      bag_count_remarks: bagRemarks.trim(),
      weight_remarks: bagRemarks.trim(),
    });
    onClose();
  };

  return (
    <div className="pos-held-modal-backdrop" onClick={onClose}>
      <div
        className="pos-dialog-modal pos-weight-min-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Update Weight - ${orderNum}`}
      >
        {/* Minimal Header */}
        <div className="pos-dialog-header" style={{ marginBottom: '14px' }}>
          <div className="pos-dialog-title">
            <span style={{ fontSize: '16px' }}>⚖️</span>
            <span>Update Weight — {orderNum}</span>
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

        <form onSubmit={handleSubmit} className="pos-weight-min-form">
          {/* Compact Customer Context */}
          <div className="pos-weight-min-cust">
            <span className="pos-weight-min-cust-name">{custName}</span>
            {phone && <span className="pos-weight-min-cust-phone">{phone}</span>}
          </div>

          {/* Clean Weight Stepper */}
          <div className="pos-weight-min-box">
            <label htmlFor="weight-modal-input" className="pos-qe-field-label" style={{ marginBottom: 0 }}>
              Weight (kg) <span className="pos-qe-req">*</span>
            </label>

            <div className="pos-weight-stepper-row" style={{ justifyContent: 'center', marginTop: '4px' }}>
              <button
                type="button"
                className="pos-weight-step-btn"
                style={{ borderRadius: '999px' }}
                onClick={() => adjustWeight(-0.5)}
                aria-label="Decrease weight"
              >
                −
              </button>
              <div className="pos-weight-center-box">
                <input
                  ref={inputRef}
                  id="weight-modal-input"
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  placeholder="0.00"
                  value={weightKg}
                  onChange={(e) => {
                    setWeightKg(e.target.value);
                    if (Number(e.target.value) > 0) setError('');
                  }}
                  className="pos-weight-center-input"
                />
                <span className="pos-qe-weight-unit">kg</span>
              </div>
              <button
                type="button"
                className="pos-weight-step-btn"
                style={{ borderRadius: '999px' }}
                onClick={() => adjustWeight(0.5)}
                aria-label="Increase weight"
              >
                +
              </button>
            </div>

            {error && (
              <div className="pos-qe-error" style={{ textAlign: 'center' }}>
                {error}
              </div>
            )}

            <div className="pos-weight-presets-row" style={{ justifyContent: 'center', marginTop: '4px' }}>
              {[0.5, 1, 2, 5].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="pos-weight-preset-pill"
                  onClick={() => adjustWeight(preset)}
                >
                  +{preset} kg
                </button>
              ))}
              {numericWeight > 0 && (
                <button
                  type="button"
                  className="pos-weight-preset-pill"
                  onClick={() => setWeightKg('')}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Optional Remarks */}
          <div>
            <label className="pos-qe-field-label" htmlFor="weight-modal-remarks">
              Remarks (Optional)
            </label>
            <input
              id="weight-modal-remarks"
              type="text"
              className="pos-qe-input"
              style={{ marginTop: '4px' }}
              placeholder="e.g. 1 laundry bag"
              value={bagRemarks}
              onChange={(e) => setBagRemarks(e.target.value)}
            />
          </div>

          {/* Footer */}
          <div className="pos-weight-footer">
            <button type="button" className="pos-dialog-cancel-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pos-dialog-confirm-btn">
              Save Weight
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
