/**
 * Kerangka layout aplikasi: Sidebar + Header global + konten halaman.
 * Header global memuat pencarian, status koneksi, notifikasi, dan avatar.
 */
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar.jsx'
import Header from './Header.jsx'

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="relative flex min-h-screen bg-surface text-slate-100">
      {/* Cahaya ambien latar */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -left-40 -top-32 h-[520px] w-[520px] rounded-full bg-accent/[0.07] blur-[120px]" />
        <div className="absolute -right-24 top-1/3 h-[460px] w-[460px] rounded-full bg-teal-500/[0.05] blur-[120px]" />
      </div>

      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <Header onOpenSidebar={() => setSidebarOpen(true)} />
        <Outlet context={{ openSidebar: () => setSidebarOpen(true) }} />
      </div>
    </div>
  )
}
