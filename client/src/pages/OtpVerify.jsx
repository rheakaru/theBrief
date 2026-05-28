import { useState, useEffect } from 'react';
import { api } from '../api.js';
import { setToken } from '../auth.js';

export default function OtpVerify({ email, onVerified }) {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(30);
  const [canResend, setCanResend] = useState(false);
  const [resendMsg, setResendMsg] = useState('');

  useEffect(() => {
    if (countdown <= 0) {
      setCanResend(true);
      return;
    }
    const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (otp.length < 6) return;
    setError('');
    setLoading(true);
    try {
      const data = await api.verifyOtp(email, otp);
      setToken(data.jwt);
      onVerified(data.isNewUser);
    } catch (err) {
      setError(err.message || 'invalid code — try again');
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!canResend) return;
    setResendMsg('');
    setError('');
    try {
      await api.requestOtp(email);
      setResendMsg('code resent');
      setCanResend(false);
      setCountdown(30);
    } catch (err) {
      setError(err.message || 'could not resend — try again');
    }
  }

  function handleOtpChange(e) {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(val);
  }

  return (
    <div className="otp-page">
      <h1 className="otp-title">check your email</h1>
      <p className="otp-email-label">we sent a code to {email}</p>
      <form className="otp-form" onSubmit={handleSubmit}>
        <input
          className="otp-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="000000"
          value={otp}
          onChange={handleOtpChange}
          autoFocus
          disabled={loading}
          maxLength={6}
        />
        {error && <span className="otp-error">{error}</span>}
        {resendMsg && <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.72rem', color: 'var(--green)' }}>{resendMsg}</span>}
        <button
          className="otp-submit-btn"
          type="submit"
          disabled={loading || otp.length < 6}
        >
          {loading ? 'verifying…' : 'verify →'}
        </button>
        {canResend ? (
          <button
            type="button"
            className="otp-resend-btn"
            onClick={handleResend}
          >
            resend code
          </button>
        ) : (
          <span className="otp-resend-countdown">resend in {countdown}s</span>
        )}
      </form>
    </div>
  );
}
