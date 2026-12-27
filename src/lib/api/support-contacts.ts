import { apiRequest } from './client'

export type SupportContacts = {
  email: string
  phone: string
  whatsapp: string
  telegram: string
}

export function getMySupportContacts(sessionToken: string): Promise<SupportContacts> {
  return apiRequest('/support/contacts', { sessionToken })
}
