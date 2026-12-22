import React, { useEffect } from 'react'

const LANDING_TITLE = 'Bê tông Hoàng Hải Bảo Lộc — Thi công Đường bộ & Bê tông Thương phẩm Lâm Đồng'

export const LandingPage: React.FC = () => {
  useEffect(() => {
    const prevTitle = document.title
    document.title = LANDING_TITLE
    return () => {
      document.title = prevTitle
    }
  }, [])

  return (
    <main className="fixed inset-0 h-dvh w-full overflow-hidden bg-[#0e0f11]">
      <iframe
        src="/landing/index.html"
        title={LANDING_TITLE}
        className="block h-full w-full border-0"
      />
    </main>
  )
}
