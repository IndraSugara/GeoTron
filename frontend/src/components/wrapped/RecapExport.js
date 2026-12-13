export function downloadRecapPng(recap, meta) {
  if (!recap) return
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // Latar gelap geospasial
  const bg = ctx.createLinearGradient(0, 0, 1080, 1350)
  bg.addColorStop(0, '#040b16')
  bg.addColorStop(0.5, '#07182a')
  bg.addColorStop(1, '#030811')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1080, 1350)

  // Cahaya aksen
  const glow1 = ctx.createRadialGradient(180, 180, 20, 180, 180, 420)
  glow1.addColorStop(0, 'rgba(34, 211, 238, 0.25)')
  glow1.addColorStop(1, 'rgba(34, 211, 238, 0)')
  ctx.fillStyle = glow1
  ctx.fillRect(0, 0, 1080, 1350)

  const glow2 = ctx.createRadialGradient(900, 1120, 20, 900, 1120, 460)
  glow2.addColorStop(0, 'rgba(251, 113, 133, 0.18)')
  glow2.addColorStop(1, 'rgba(251, 113, 133, 0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, 1080, 1350)

  ctx.fillStyle = '#22d3ee'
  ctx.font = '700 22px Inter, sans-serif'
  ctx.fillText('GEOFACT · MAGMA INDONESIA', 80, 100)

  ctx.fillStyle = '#ffffff'
  ctx.font = '800 62px Inter, sans-serif'
  ctx.fillText('GeoFact', 80, 180)
  ctx.fillText('Geohazard in Review', 80, 250)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '500 26px Inter, sans-serif'
  ctx.fillText(`Periode: ${recap.period?.label ?? '-'}`, 80, 310)

  const cards = [
    {
      label: 'TOTAL CATATAN TERANALISIS',
      value: String((recap.total_records_analyzed ?? 0).toLocaleString('id-ID')),
      sub: 'Catatan resmi MAGMA v2 terambil',
      accent: '#22d3ee',
    },
    {
      label: 'KATEGORI TERBANYAK',
      value: recap.dominant_category?.label ?? 'Data belum mencukupi',
      sub: recap.dominant_category
        ? `${recap.dominant_category.count.toLocaleString('id-ID')} catatan (${recap.dominant_category.percentage}%)`
        : '-',
      accent: '#fb7185',
    },
    {
      label: 'WILAYAH PALING TERWAKILI',
      value: recap.most_represented_region?.region ?? 'Data belum mencukupi',
      sub: recap.most_represented_region
        ? `${recap.most_represented_region.count.toLocaleString('id-ID')} catatan beratribut provinsi`
        : '-',
      accent: '#34d399',
    },
    {
      label: 'BULAN DENGAN CATATAN TERBANYAK',
      value: recap.most_active_month?.label ?? 'Data belum mencukupi',
      sub: recap.most_active_month
        ? `${recap.most_active_month.total.toLocaleString('id-ID')} catatan (WIB)`
        : '-',
      accent: '#f59e0b',
    },
  ]

  let y = 370
  for (const card of cards) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(80, y, 920, 175, 24)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = card.accent
    ctx.font = '700 18px Inter, sans-serif'
    ctx.fillText(card.label, 116, y + 48)

    ctx.fillStyle = '#ffffff'
    ctx.font = '800 42px Inter, sans-serif'
    ctx.fillText(card.value.slice(0, 34), 116, y + 106)

    ctx.fillStyle = '#94a3b8'
    ctx.font = '500 22px Inter, sans-serif'
    ctx.fillText(card.sub.slice(0, 62), 116, y + 146)

    y += 200
  }

  ctx.fillStyle = '#64748b'
  ctx.font = '500 18px Inter, sans-serif'
  ctx.fillText(
    `Sumber: ${meta?.source ?? 'MAGMA Indonesia Open API v2'}`,
    80,
    1230,
  )
  ctx.fillText(
    `Diambil: ${meta?.retrieved_at ?? '-'} · Statistik deskriptif (bukan prediksi/skor bahaya)`,
    80,
    1265,
  )

  const link = document.createElement('a')
  link.download = `geofact-${recap.period?.year ?? 'summary'}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}
