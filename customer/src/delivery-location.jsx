import { apiUrl } from './api.js';
import React, {useEffect, useRef, useState} from 'react';
import './delivery-location.css';

function getPosition() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    });
  });
}

export function DeliveryLocation({token, disabled, onApply}) {
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [message, setMessage] = useState('');
  const active = useRef(null);

  useEffect(() => {
    setBusy(false);
    setSuggestion(null);
    setMessage('');
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [token]);

  async function locate() {
    if (disabled || active.current) return;
    setSuggestion(null);
    setMessage('');
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage('Location requires HTTPS (or localhost) and browser permission. Enter your address manually.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    let timeout;
    try {
      const position = await getPosition();
      if (controller.signal.aborted) return;
      timeout = setTimeout(() => controller.abort(), 16000);
      const response = await fetch(apiUrl('delivery-location/reverse'), {
        method: 'POST',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token,
        },
        body: JSON.stringify({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      });
      if (response.status === 401 || response.status === 403) {
        throw new Error('Session expired. Sign in again or enter your address manually.');
      }
      if (response.status === 429) {
        throw new Error('Too many location requests. Wait a minute or enter your address manually.');
      }
      const result = await response.json();
      if (!response.ok || !result.success || typeof result.data?.address !== 'string' || !result.data.address.trim()) {
        throw new Error([422, 503].includes(response.status)
          ? 'Address lookup is unavailable or no address was found. Enter your address manually or try again.'
          : 'Unable to find an address. Enter your address manually or retry.');
      }
      if (active.current === controller && !controller.signal.aborted) {
        setSuggestion({
          address: result.data.address.trim().slice(0, 1000),
          pincode: /^[0-9]{6}$/.test(String(result.data.pincode || '')) ? String(result.data.pincode) : '',
          attribution: result.data.attribution || '',
        });
      }
    } catch (err) {
      if (active.current !== controller) return;
      const text = err?.code === 1 ? 'Location permission denied. Allow it in browser settings, or enter your address manually.' :
        err?.code === 2 ? 'Location unavailable. Turn on device location or enter your address manually.' :
        err?.code === 3 || controller.signal.aborted ? 'Location request timed out. Retry or enter your address manually.' :
        err instanceof Error && !(err instanceof TypeError) && !(err instanceof SyntaxError) ? err.message :
        'Unable to find your address. Check your connection or enter it manually.';
      setMessage(text);
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="delivery-location">
    <button type="button" className="delivery-location-trigger" disabled={disabled || busy} onClick={locate}>
      <span className="delivery-location-icon" aria-hidden="true">◎</span>
      {busy ? 'Finding your address…' : 'Use Current Location'}
    </button>
    <small>Optional. Uses your device location and an address lookup service to suggest a delivery address.</small>
    {message && <p className="delivery-location-message" role="status">{message}</p>}
    {suggestion && <div className="delivery-location-preview" role="region" aria-label="Suggested delivery address">
      <strong>Confirm delivery address</strong>
      <p>{suggestion.address}</p>
      <p>{suggestion.pincode ? 'PIN code: ' + suggestion.pincode : 'PIN code not found. Enter it manually.'}</p>
      <small>Check the suggested address and add your house or flat number and landmark if needed. This replaces the current address and PIN code.</small>
      <small>Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a>
        {suggestion.attribution ? ' · ' + suggestion.attribution : ''}</small>
      <div className="delivery-location-actions">
        <button type="button" className="secondary" onClick={() => setSuggestion(null)}>Cancel</button>
        <button type="button" disabled={disabled} onClick={() => {
          onApply(suggestion.address, suggestion.pincode);
          setSuggestion(null);
          setMessage('Address filled. Please review before ordering.');
        }}>Use address</button>
      </div>
    </div>}
  </div>;
}
