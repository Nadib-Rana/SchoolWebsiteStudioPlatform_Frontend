'use client'

import { useState } from 'react'
import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'
import { api } from '@/lib/api-client'
import { useStudio } from '@/context/StudioContext'

interface ForgotPasswordFormProps {
  initialEmail?: string
  onBackToLogin: (prefillEmail?: string, successMsg?: string) => void
  onError: (msg: string) => void
}

export function ForgotPasswordForm({
  initialEmail = '',
  onBackToLogin,
  onError,
}: ForgotPasswordFormProps) {
  const { notify } = useStudio()
  const [step, setStep] = useState<'request' | 'reset'>('request')
  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [infoMessage, setInfoMessage] = useState('')

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) {
      onError('Please enter your account email address.')
      return
    }
    setLoading(true)
    onError('')
    try {
      const res = await api.auth.forgotPassword(cleanEmail)
      const msg =
        res?.data?.message ||
        res?.message ||
        'If an account with that email exists, a 6-digit reset code has been sent.'
      setInfoMessage(msg)
      notify('Reset code sent — check your email inbox.')
      setStep('reset')
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to send reset code.'
      onError(msg)
      notify(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleResendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) return
    setLoading(true)
    onError('')
    try {
      await api.auth.forgotPassword(cleanEmail)
      setInfoMessage(`A fresh 6-digit reset code has been sent to ${cleanEmail}.`)
      notify('Reset code resent.')
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Could not resend reset code.'
      onError(msg)
      notify(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanEmail = email.trim().toLowerCase()
    const cleanCode = code.trim()
    if (!cleanCode) {
      onError('Please enter the 6-digit verification code from your email.')
      return
    }
    if (newPassword.length < 6) {
      onError('New password must be at least 6 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      onError('Passwords do not match.')
      return
    }

    setLoading(true)
    onError('')
    try {
      await api.auth.resetPassword({
        email: cleanEmail,
        code: cleanCode,
        newPassword,
      })
      const successMsg =
        'Password reset successfully! Sign in with your new password.'
      notify(successMsg)
      onBackToLogin(cleanEmail, successMsg)
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Invalid or expired verification code.'
      onError(msg)
      notify(msg)
    } finally {
      setLoading(false)
    }
  }

  if (step === 'request') {
    return (
      <form onSubmit={handleRequestOtp}>
        <label>
          Account email address
          <input
            type="email"
            required
            placeholder="admin@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <div style={{ marginTop: '18px' }}>
          <Button kind="primary" type="submit" disabled={loading}>
            {loading ? 'Sending code...' : 'Send reset code'}{' '}
            <Icon name="arrow" size={15} />
          </Button>
        </div>

        <div style={{ marginTop: '14px', textAlign: 'center' }}>
          <button
            type="button"
            onClick={() => onBackToLogin(email.trim())}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#2563eb',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ← Back to sign in
          </button>
        </div>
      </form>
    )
  }

  return (
    <form onSubmit={handleResetPassword}>
      {infoMessage && (
        <div
          style={{
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            color: '#1e40af',
            padding: '10px 12px',
            borderRadius: '8px',
            fontSize: '12.5px',
            marginBottom: '14px',
            lineHeight: 1.45,
          }}
        >
          {infoMessage}
        </div>
      )}

      <label>
        Email address
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>

      <label>
        6-digit verification code
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          placeholder="123456"
          maxLength={8}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </label>

      <label>
        New password
        <div className="password">
          <input
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            placeholder="At least 6 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
              padding: '4px',
            }}
            title={showPassword ? 'Hide password' : 'Show password'}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            <Icon name="eye" size={16} />
          </button>
        </div>
      </label>

      <label>
        Confirm new password
        <input
          type={showPassword ? 'text' : 'password'}
          required
          minLength={6}
          placeholder="Re-enter new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
      </label>

      <div style={{ marginTop: '18px' }}>
        <Button kind="primary" type="submit" disabled={loading}>
          {loading ? 'Resetting password...' : 'Reset password'}{' '}
          <Icon name="arrow" size={15} />
        </Button>
      </div>

      <div
        style={{
          marginTop: '14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '13px',
        }}
      >
        <button
          type="button"
          onClick={() => onBackToLogin(email.trim())}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#64748b',
            cursor: 'pointer',
          }}
        >
          ← Back to sign in
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={handleResendOtp}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#2563eb',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Resend code
        </button>
      </div>
    </form>
  )
}

