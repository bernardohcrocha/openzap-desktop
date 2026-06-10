"use client"

import dynamic from "next/dynamic"

const CampaignDetailPage = dynamic(
  () => import("./campaign-detail"),
  { ssr: false }
)

export default CampaignDetailPage
