/* eslint-disable @typescript-eslint/no-explicit-any */
import { API_BASE_URL, type ApiSession } from './api-session'
import {
  compressImageFile,
  type CompressImageOptions,
} from '../utils/image-compress'

export function createAuthAndStorageEndpoints(session: ApiSession) {
  return {
    auth: {
      register: async (data: {
        email: string
        password: string
        firstName?: string
        lastName?: string
        username?: string
      }) => {
        return session.request<any>('/auth/register', {
          method: 'POST',
          body: JSON.stringify(data),
        })
      },
      login: async (identifier: string, password: string, rememberMe = true) => {
        const res = await session.request<any>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        })
        if (res.data?.accessToken) {
          session.setRememberMe(rememberMe)
          session.setAuthToken(res.data.accessToken)
          if (res.data.refreshToken) {
            session.setRefreshToken(res.data.refreshToken)
          }
          const currentStored = session.getActiveSchoolId()
          const defaultSchool = res.data.user?.activeSchool
          if (defaultSchool?.id) {
            if (!currentStored || currentStored === 'northfield-high') {
              session.setActiveSchoolId(defaultSchool.id)
              if (defaultSchool.slug) {
                session.setActiveSchoolSlug(defaultSchool.slug)
              }
            }
          }
        }
        return res
      },
      getProfile: async () => {
        return session.request<any>('/auth/me')
      },
      forgotPassword: async (email: string) => {
        return session.request<any>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim().toLowerCase() }),
        })
      },
      resetPassword: async (data: {
        email: string
        code: string
        newPassword: string
      }) => {
        return session.request<any>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            email: data.email.trim().toLowerCase(),
            code: data.code.trim(),
            newPassword: data.newPassword,
          }),
        })
      },
      logout: async () => {
        try {
          const refreshToken = session.getRefreshToken()
          if (refreshToken) {
            await session.request('/auth/logout', {
              method: 'POST',
              body: JSON.stringify({ refreshToken }),
            })
          }
        } catch {
          // ignore logout network errors
        } finally {
          session.clearAuthToken()
        }
      },
    },

    storage: {
      upload: async (file: File, compressOptions?: CompressImageOptions) => {
        const preparedFile = await compressImageFile(file, compressOptions)
        const formData = new FormData()
        formData.append('file', preparedFile)
        const token = session.getAuthToken()
        const schoolId = session.getActiveSchoolId()
        const headers: Record<string, string> = {}
        if (token) headers['Authorization'] = `Bearer ${token}`
        if (schoolId) headers['x-school-id'] = schoolId
        const res = await fetch(`${API_BASE_URL}/storage/upload`, {
          method: 'POST',
          headers,
          body: formData,
        })
        const rawText = await res.text()
        let json: any
        try {
          json = JSON.parse(rawText)
        } catch {
          json = {
            success: res.ok,
            message: rawText || `HTTP ${res.status}`,
          }
        }
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Failed to upload file to MinIO')
        }
        const payload = (json.data || json) as { key: string; publicUrl: string }
        return {
          ...payload,
          sizeBytes: preparedFile.size,
          mimeType: preparedFile.type || file.type,
        }
      },
      getPresignedUploadUrl: async (filename: string, bucket?: string) => {
        return session.request<{
          uploadUrl: string
          key: string
          publicUrl: string
        }>('/storage/presign-upload', {
          method: 'POST',
          body: JSON.stringify({ filename, bucket }),
        })
      },
      delete: async (key: string, bucket?: string) => {
        return session.request<{ success: boolean; key: string }>(
          '/storage/delete',
          {
            method: 'POST',
            body: JSON.stringify({ key, bucket }),
          },
        )
      },
    },

    publicSite: {
      getSite: async (slug = 'northfield-high') => {
        return session.request<any>(
          `/public/site?slug=${encodeURIComponent(slug)}`,
        )
      },
      submitInquiry: async (inquiry: {
        schoolSlug: string
        fullName: string
        email: string
        phone?: string
        subject: string
        message: string
      }) => {
        return session.request<any>('/public/inquiries', {
          method: 'POST',
          body: JSON.stringify(inquiry),
        })
      },
    },

    inquiries: {
      list: async (schoolId?: string) => {
        const id = schoolId || session.getActiveSchoolId()
        return session.request<any>(`/schools/${id}/inquiries`)
      },
      update: async (
        inquiryId: string,
        data: {
          status: string
          responseNotes?: string
          replyMessage?: string
          sendEmailReply?: boolean
        },
        schoolId?: string,
      ) => {
        const id = schoolId || session.getActiveSchoolId()
        return session.request<any>(`/schools/${id}/inquiries/${inquiryId}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        })
      },
      delete: async (inquiryId: string, schoolId?: string) => {
        const id = schoolId || session.getActiveSchoolId()
        return session.request<any>(`/schools/${id}/inquiries/${inquiryId}`, {
          method: 'DELETE',
        })
      },
    },
  }
}
