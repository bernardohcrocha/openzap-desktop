import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatPhone(phone: string): string {
  return formatPhoneIntl(phone)
}

/**
 * Format phone number with international mask detection.
 * Detects country by prefix and applies the appropriate mask.
 * Falls back to raw digits with + prefix if country is unknown.
 */
export function formatPhoneIntl(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  if (!digits) return phone

  // Brazil +55
  if (digits.startsWith("55") && digits.length >= 12) {
    const rest = digits.slice(2)
    const ddd = rest.slice(0, 2)
    if (rest.length === 10) {
      // +55 (DD) 9XXXX-XXXX
      return `+55 (${ddd}) ${rest.slice(2, 7)}-${rest.slice(7)}`
    }
    if (rest.length === 9) {
      // +55 (DD) XXXX-XXXX (older format without the 9)
      return `+55 (${ddd}) ${rest.slice(2, 6)}-${rest.slice(6)}`
    }
    return `+55 (${ddd}) ${rest.slice(2)}`
  }

  // USA/Canada +1
  if (digits.startsWith("1") && digits.length === 11) {
    const rest = digits.slice(1)
    return `+1 (${rest.slice(0, 3)}) ${rest.slice(3, 6)}-${rest.slice(6)}`
  }

  // Portugal +351
  if (digits.startsWith("351") && digits.length === 12) {
    const rest = digits.slice(3)
    return `+351 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`
  }

  // Spain +34
  if (digits.startsWith("34") && digits.length === 12) {
    const rest = digits.slice(2)
    return `+34 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`
  }

  // Argentina +54
  if (digits.startsWith("54") && digits.length >= 12) {
    const rest = digits.slice(2)
    return `+54 ${rest.slice(0, 2)} ${rest.slice(2, 6)}-${rest.slice(6)}`
  }

  // Mexico +52
  if (digits.startsWith("52") && digits.length >= 12) {
    const rest = digits.slice(2)
    return `+52 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`
  }

  // UK +44
  if (digits.startsWith("44") && digits.length >= 11) {
    const rest = digits.slice(2)
    if (rest.length === 10) {
      return `+44 ${rest.slice(0, 4)} ${rest.slice(4, 7)} ${rest.slice(7)}`
    }
    return `+44 ${rest}`
  }

  // Germany +49
  if (digits.startsWith("49") && digits.length >= 11) {
    const rest = digits.slice(2)
    return `+49 ${rest.slice(0, 3)} ${rest.slice(3)}`
  }

  // France +33
  if (digits.startsWith("33") && digits.length >= 11) {
    const rest = digits.slice(2)
    return `+33 ${rest.slice(0, 1)} ${rest.slice(1, 3)} ${rest.slice(3, 5)} ${rest.slice(5, 7)} ${rest.slice(7)}`
  }

  // Colombia +57
  if (digits.startsWith("57") && digits.length === 12) {
    const rest = digits.slice(2)
    return `+57 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`
  }

  // Chile +56
  if (digits.startsWith("56") && digits.length === 11) {
    const rest = digits.slice(2)
    return `+56 ${rest.slice(0, 1)} ${rest.slice(1, 5)} ${rest.slice(5)}`
  }

  // Peru +51
  if (digits.startsWith("51") && digits.length === 11) {
    const rest = digits.slice(2)
    return `+51 ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`
  }

  // Fallback: just prepend + and group by 3s
  const groups: string[] = []
  for (let i = 0; i < digits.length; i += 3) {
    groups.push(digits.slice(i, i + 3))
  }
  return `+${groups.join(" ")}`
}
