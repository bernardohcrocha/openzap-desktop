"use client"

import { Input } from "@/components/ui/input"

const TIME_ZONE_OPTIONS = [
  { value: "UTC", label: "UTC" },
  { value: "America/Sao_Paulo", label: "São Paulo" },
  { value: "America/New_York", label: "New York" },
  { value: "America/Chicago", label: "Chicago" },
  { value: "America/Denver", label: "Denver" },
  { value: "America/Los_Angeles", label: "Los Angeles" },
  { value: "America/Mexico_City", label: "Mexico City" },
  { value: "America/Bogota", label: "Bogotá" },
  { value: "America/Lima", label: "Lima" },
  { value: "America/Santiago", label: "Santiago" },
  { value: "America/Argentina/Buenos_Aires", label: "Buenos Aires" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Lisbon", label: "Lisbon" },
  { value: "Europe/Madrid", label: "Madrid" },
  { value: "Europe/Paris", label: "Paris" },
  { value: "Europe/Berlin", label: "Berlin" },
  { value: "Europe/Rome", label: "Rome" },
  { value: "Asia/Dubai", label: "Dubai" },
  { value: "Asia/Kolkata", label: "India" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Asia/Shanghai", label: "Shanghai" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Australia/Sydney", label: "Sydney" },
]

function formatOffset(timeZone: string) {
  try {
    const part = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date()).find(item => item.type === "timeZoneName")?.value
    if (!part || part === "GMT") return "UTC+00:00"
    const match = part.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/)
    if (!match) return part.replace("GMT", "UTC")
    return `UTC${match[1]}${match[2].padStart(2, "0")}:${match[3] || "00"}`
  } catch {
    return "UTC"
  }
}

export function TimezoneSelect({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const listId = `${id}-options`
  const selected = TIME_ZONE_OPTIONS.find(option => option.value === value)

  return (
    <>
      <Input
        id={id}
        list={listId}
        value={selected ? `${formatOffset(selected.value)} ${selected.label} - ${selected.value}` : value}
        onChange={event => {
          const raw = event.target.value
          const option = TIME_ZONE_OPTIONS.find(item => raw.includes(item.value) || raw === item.value)
          onChange(option?.value || raw)
        }}
        onBlur={event => {
          const raw = event.target.value
          const option = TIME_ZONE_OPTIONS.find(item => raw.includes(item.value) || raw === item.value)
          if (option) onChange(option.value)
        }}
        placeholder={placeholder}
      />
      <datalist id={listId}>
        {TIME_ZONE_OPTIONS.map(option => (
          <option key={option.value} value={`${formatOffset(option.value)} ${option.label} - ${option.value}`} />
        ))}
      </datalist>
    </>
  )
}
