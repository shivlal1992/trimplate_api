import React, {useEffect, useState} from 'react';
import {get} from './api.js';

const money = paise => (paise / 100).toLocaleString('en-IN', {
  style: 'currency', currency: 'INR'
});

export function useDeliveryPricing(subtotal) {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setSettings(null);
    setLoading(true);
    const timeout = setTimeout(() => controller.abort(), 15000);

    (async () => {
      try {
        // Use the same API base and JSON parsing as the working catalogue.
        const p = await get('/delivery-settings', controller.signal);
        if (!p || ![p.fee_paise, p.free_minimum_paise].every(
          x => Number.isSafeInteger(x) && x >= 0
        )) {
          throw new Error('Invalid delivery pricing');
        }
        if (alive) setSettings(p);
      } catch {
        if (alive) setSettings(null);
      } finally {
        clearTimeout(timeout);
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [revision]);

  const cents = Math.round(Number(subtotal) * 100);
  let quote = null;
  if (settings && Number.isSafeInteger(cents) && cents >= 0) {
    const fee = cents < settings.free_minimum_paise ? settings.fee_paise : 0;
    quote = {
      fee,
      total: cents + fee,
      remaining: Math.max(0, settings.free_minimum_paise - cents)
    };
  }

  return {
    quote, loading,
    retry: () => {
      setSettings(null);
      setLoading(true);
      setRevision(x => x + 1);
    }
  };
}

export function DeliveryPriceRows({pricing, subtotal, subscription = false}) {
  const q = pricing.quote;
  return (
    <div className="tp-delivery-price-rows">
      <div className="price">
        <span>Subtotal</span>
        <strong>{money(Math.round(Number(subtotal) * 100))}</strong>
      </div>
      <div className="price">
        <span>Delivery charge</span>
        <strong>{q ? (q.fee === 0 ? 'FREE' : money(q.fee)) : '-'}</strong>
      </div>
      <hr />
      <div className="price">
        <b>Total</b>
        <strong>{q ? money(q.total) : '-'}</strong>
      </div>
      {q ? (
        <p>{q.fee === 0
          ? 'Free delivery applied.'
          : subscription
            ? 'Delivery charge applies once to this booking.'
            : `Add ${money(q.remaining)} more for free delivery.`
        }</p>
      ) : pricing.loading ? (
        <p role="status">Checking delivery charges...</p>
      ) : (
        <p role="alert">
          Delivery charges unavailable.{' '}
          <button type="button" className="secondary" onClick={pricing.retry}>
            Retry
          </button>
        </p>
      )}
    </div>
  );
}
