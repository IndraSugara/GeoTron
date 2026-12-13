import { useState } from 'react'
import { Link } from 'react-router-dom'
import AnimatedNumber from './AnimatedNumber.jsx'
import { CategoryRankingChart, MonthlyTimelineChart } from './StoryCharts.jsx'
import MapPanel from '../map/MapPanel.jsx'
import { formatDateTime } from '../../utils/format.js'

const COMPLETENESS_TONE = {
  complete: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  partial: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
  unavailable: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
}

const COMPLETENESS_LABEL = {
  complete: 'Cakupan lengkap',
  partial: 'Dataset parsial',
  unavailable: 'Sumber tidak tersedia',
}

export function InsightMeta({ insight, fallbackSource, meta }) {
  const completeness = insight?.completeness
  const status = completeness?.status ?? 'partial'
  const tone = COMPLETENESS_TONE[status] ?? COMPLETENESS_TONE.partial
  const retrievedAt = insight?.retrieved_at ?? meta?.retrieved_at

  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-400">
      <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${tone}`}>
        {COMPLETENESS_LABEL[status] ?? status}
      </span>
      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5">
        Periode: <strong className="text-slate-200">{meta?.period?.label ?? '-'}</strong>
      </span>
      <span className="truncate">
        Sumber: <strong className="text-slate-300">{insight?.source ?? fallbackSource ?? 'MAGMA v2'}</strong>
      </span>
      <span className="ml-auto font-mono text-[10.5px] text-slate-500">
        Diambil {formatDateTime(retrievedAt)}
      </span>
      {completeness?.note ? (
        <p className="w-full text-[11px] leading-relaxed text-slate-400">{completeness.note}</p>
      ) : null}
    </div>
  )
}

function InsufficientBox({ message }) {
  return (
    <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5 text-center text-sm text-amber-100">
      {message ?? 'Data tidak mencukupi untuk menghasilkan insight ini'}
    </div>
  )
}

function GlobeJumpButton({ onClick, label = 'Lihat di Globe 3D' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-3 py-1 text-[11px] font-semibold text-accent transition hover:bg-accent/25"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
        <circle cx="12" cy="10" r="2.2" />
      </svg>
      <span>{label}</span>
    </button>
  )
}

/* ---------------- STORY 01: Indonesia's Geohazard Overview ---------------- */
export function StoryOverview({ data, meta }) {
  const ov = data?.overview
  const catMap = Object.fromEntries((ov?.categories ?? []).map((c) => [c.key, c]))

  const cards = [
    { key: 'earthquake', title: 'Kajian Gempa Bumi', accent: 'from-amber-400/20 to-amber-500/5 border-amber-400/25 text-amber-300', item: catMap.earthquake },
    { key: 'eruption', title: 'Laporan Letusan (VEN)', accent: 'from-rose-400/20 to-rose-500/5 border-rose-400/25 text-rose-300', item: catMap.eruption },
    { key: 'ground_movement', title: 'Gerakan Tanah', accent: 'from-emerald-400/20 to-emerald-500/5 border-emerald-400/25 text-emerald-300', item: catMap.ground_movement },
    { key: 'press_release', title: 'Laporan Khusus (Rilis)', accent: 'from-violet-400/20 to-violet-500/5 border-violet-400/25 text-violet-300', item: catMap.press_release },
    { key: 'vona', title: 'Notifikasi VONA', accent: 'from-sky-400/20 to-sky-500/5 border-sky-400/25 text-sky-300', item: catMap.vona },
    { key: 'volcano_list', title: 'Gunung Api di Daftar Aktif', accent: 'from-cyan-400/20 to-cyan-500/5 border-cyan-400/25 text-accent', count: ov?.volcano_list_count ?? 0, apiNote: 'Daftar /volcano/list' },
  ]

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-accent">Story 01 · Ikhtisar Nasional</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-5xl">
          <AnimatedNumber value={ov?.total_records_retrieved ?? 0} />{' '}
          <span className="bg-gradient-to-r from-cyan-300 to-teal-200 bg-clip-text text-transparent">
            catatan resmi
          </span>{' '}
          terkumpul.
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">
          Ringkasan catatan yang berhasil diambil dari MAGMA Open API v2 untuk periode{' '}
          <strong className="text-white">{meta?.period?.label}</strong>. Angka menunjukkan jumlah catatan terambil pada halaman yang diproses, bukan klaim total kejadian nasional.
        </p>
      </div>

      {ov?.insight?.insufficient ? (
        <InsufficientBox message={ov.insight.message} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const val = card.item ? card.item.count : card.count
            const totalApi = card.item?.total_available_api
            return (
              <div
                key={card.key}
                className={`rounded-2xl border bg-gradient-to-br p-4 backdrop-blur-md ${card.accent}`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  {card.title}
                </p>
                <p className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                  <AnimatedNumber value={val ?? 0} />
                </p>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {totalApi !== null && totalApi !== undefined
                    ? `${val.toLocaleString('id-ID')} terambil dari ${totalApi.toLocaleString('id-ID')} di API`
                    : card.apiNote ?? 'Catatan terambil'}
                </p>
              </div>
            )
          })}
        </div>
      )}

      {ov?.dashboard_statistics ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-slate-300">
          <span className="font-semibold text-accent">Statistik Dashboard Resmi MAGMA</span>{' '}
          ({ov.dashboard_statistics.period_days} hari):{' '}
          VAR <strong className="text-white">{ov.dashboard_statistics.var ?? '-'}</strong> ·{' '}
          VEN <strong className="text-white">{ov.dashboard_statistics.ven ?? '-'}</strong> ·{' '}
          VONA <strong className="text-white">{ov.dashboard_statistics.vona ?? '-'}</strong>
        </div>
      ) : null}

      <InsightMeta insight={ov?.insight} meta={meta} />
    </div>
  )
}

/* ---------------- STORY 02: Most Recorded Category ---------------- */
export function StoryTopCategory({ data, meta }) {
  const tc = data?.top_category
  const winner = tc?.insight?.context?.winner

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-rose-300">Story 02 · Kategori Terbanyak</p>
        {tc?.insight?.insufficient ? (
          <>
            <h2 className="mt-2 text-3xl font-extrabold text-white">Kategori Paling Banyak Tercatat</h2>
            <div className="mt-4"><InsufficientBox message={tc.insight.message} /></div>
          </>
        ) : (
          <>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-5xl">
              {winner?.label}
            </h2>
            <p className="mt-2 text-lg text-slate-200">
              Menyumbang{' '}
              <span className="font-extrabold text-accent">
                <AnimatedNumber value={winner?.percentage ?? 0} decimals={1} suffix="%" />
              </span>{' '}
              ({winner?.count?.toLocaleString('id-ID')} dari {tc?.total_records?.toLocaleString('id-ID')} catatan terambil).
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Catatan: Peringkat ini hanya mengukur volume catatan yang dipublikasikan dalam dataset, bukan kategori yang paling berbahaya.
            </p>
          </>
        )}
      </div>

      {!tc?.insight?.insufficient ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <CategoryRankingChart ranking={tc?.ranking ?? []} />
        </div>
      ) : null}

      <InsightMeta insight={tc?.insight} meta={meta} />
    </div>
  )
}

/* ---------------- STORY 03: Geographic Spotlight ---------------- */
export function StoryGeography({ data, meta, onFocusGlobe }) {
  const geo = data?.geography
  const topRegions = geo?.top_regions ?? []

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-300">Story 03 · Sorotan Geografis</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          {topRegions[0]
            ? `${topRegions[0].region} memimpin jumlah catatan wilayah.`
            : 'Distribusi Wilayah Catatan Geohazard'}
        </h2>
        <p className="mt-2 text-xs text-slate-300">
          Disusun khusus dari atribut provinsi resmi pada API (laporan gerakan tanah serta gunung api terpetakan). Klik wilayah dengan koordinat untuk terbang ke Globe 3D GeoTron.
        </p>
      </div>

      {geo?.insight?.insufficient ? (
        <InsufficientBox message={geo.insight.message} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              5 Provinsi dengan Catatan Terbanyak
            </p>
            {topRegions.map((reg, idx) => (
              <div
                key={reg.region}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 font-mono text-xs font-bold text-accent">
                      {idx + 1}
                    </span>
                    <p className="truncate font-semibold text-white">{reg.region}</p>
                  </div>
                  <p className="mt-1 pl-8 text-[11px] text-slate-400">
                    {reg.count.toLocaleString('id-ID')} catatan ({reg.percentage}%)
                    {reg.breakdown?.eruption ? ` · VEN ${reg.breakdown.eruption}` : ''}
                    {reg.breakdown?.ground_movement ? ` · GT ${reg.breakdown.ground_movement}` : ''}
                    {reg.breakdown?.vona ? ` · VONA ${reg.breakdown.vona}` : ''}
                  </p>
                </div>
                {reg.center ? (
                  <GlobeJumpButton
                    label="Terbang"
                    onClick={() =>
                      onFocusGlobe({
                        id: `region-${reg.region}`,
                        latitude: reg.center.latitude,
                        longitude: reg.center.longitude,
                        altitude: 450_000,
                        label: reg.region,
                      })
                    }
                  />
                ) : null}
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Lokasi Kajian Gempa Tersering (Field Lokasi MAGMA)
              </p>
              {geo?.top_earthquake_locations?.length > 0 ? (
                <ul className="mt-2.5 space-y-2">
                  {geo.top_earthquake_locations.map((loc) => (
                    <li key={loc.location} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-200">{loc.location}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-amber-300">{loc.count}</span>
                        {loc.latitude !== null && loc.longitude !== null ? (
                          <button
                            type="button"
                            onClick={() =>
                              onFocusGlobe({
                                id: `eqloc-${loc.location}`,
                                latitude: loc.latitude,
                                longitude: loc.longitude,
                                altitude: 180_000,
                                label: loc.location,
                              })
                            }
                            className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-accent hover:border-accent/50"
                          >
                            3D
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Data lokasi gempa belum tersedia pada periode ini.</p>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Sebaran Gunung Api Terpantau per Provinsi
              </p>
              {geo?.top_volcano_provinces?.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {geo.top_volcano_provinces.map((vp) => (
                    <span
                      key={vp.province}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-200"
                    >
                      {vp.province}: <strong className="text-accent">{vp.count}</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Daftar gunung api tidak tersedia.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <InsightMeta insight={geo?.insight} meta={meta} />
    </div>
  )
}

/* ---------------- STORY 04: The Timeline Story ---------------- */
export function StoryTimeline({ data, meta }) {
  const tl = data?.timeline

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">Story 04 · Linimasa Catatan</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          {tl?.highest_month
            ? `Puncak catatan terbit di ${tl.highest_month.label}.`
            : 'Distribusi Bulanan Catatan'}
        </h2>
        <p className="mt-1.5 text-xs text-slate-300">{tl?.methodology_note}</p>
      </div>

      {tl?.insight?.insufficient ? (
        <InsufficientBox message={tl.insight.message} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/10 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Bulan dengan Catatan Terbanyak
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-white">{tl?.highest_month?.label ?? '-'}</p>
              <p className="text-xs text-slate-300">
                {tl?.highest_month?.total?.toLocaleString('id-ID') ?? 0} catatan ({tl?.timezone_display})
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Bulan dengan Catatan Paling Sedikit
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-white">{tl?.lowest_month?.label ?? '-'}</p>
              <p className="text-xs text-slate-300">
                {tl?.lowest_month?.total?.toLocaleString('id-ID') ?? 0} catatan
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <MonthlyTimelineChart series={tl?.monthly_series ?? []} />
          </div>

          {tl?.yearly_comparison?.length > 1 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Perbandingan Antar Tahun (Catatan Terambil)
              </p>
              <div className="flex flex-wrap gap-2">
                {tl.yearly_comparison.map((yr) => (
                  <div key={yr.year} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs">
                    <span className="font-mono font-bold text-accent">{yr.year}</span>
                    <span className="ml-2 text-white">{yr.total.toLocaleString('id-ID')} catatan</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      <InsightMeta insight={tl?.insight} meta={meta} />
    </div>
  )
}

/* ---------------- STORY 05: Earthquake Facts ---------------- */
export function StoryEarthquake({ data, meta, onFocusGlobe }) {
  const eq = data?.earthquake

  const factCards = [
    { key: 'highest', label: 'Magnitudo Tertinggi', insight: eq?.highest_magnitude, accent: 'border-amber-400/30 bg-amber-500/10' },
    { key: 'deepest', label: 'Hiposenter Terdalam', insight: eq?.deepest_hypocenter, accent: 'border-sky-400/25 bg-sky-500/10' },
    { key: 'shallowest', label: 'Hiposenter Terdangkal', insight: eq?.shallowest_hypocenter, accent: 'border-rose-400/25 bg-rose-500/10' },
    { key: 'average', label: 'Rata-Rata Magnitudo Sampel', insight: eq?.average_magnitude, accent: 'border-white/10 bg-white/[0.04]' },
  ]

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-300">Story 05 · Fakta Kajian Gempa</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          <AnimatedNumber value={eq?.total_records ?? 0} /> kajian gempa bumi dianalisis.
        </h2>
        <p className="mt-1.5 text-xs text-slate-300">
          Statistik deskriptif dari parameter magnitudo, kedalaman hiposenter, lokasi, MMI, dan potensi tsunami resmi MAGMA (bukan skor bahaya).
        </p>
      </div>

      {eq?.total_records === 0 ? (
        <InsufficientBox message="Data tidak mencukupi untuk menghasilkan insight ini" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {factCards.map(({ key, label, insight, accent }) => {
              const ctx = insight?.context
              return (
                <div key={key} className={`rounded-2xl border p-4 ${accent}`}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">{label}</p>
                  {insight?.insufficient ? (
                    <p className="mt-2 text-xs text-amber-200">{insight.message}</p>
                  ) : (
                    <>
                      <p className="mt-1.5 text-3xl font-extrabold text-white">{insight?.formatted_value}</p>
                      {ctx?.location ? (
                        <p className="mt-1 text-xs font-medium text-slate-200">{ctx.location}</p>
                      ) : null}
                      {ctx?.event_time_wib ? (
                        <p className="text-[11px] text-slate-400">
                          {formatDateTime(ctx.event_time_wib)} WIB (asli: {ctx.original_timestamp} {ctx.original_timezone})
                        </p>
                      ) : null}
                      {ctx?.latitude !== null && ctx?.latitude !== undefined ? (
                        <div className="mt-2.5">
                          <GlobeJumpButton
                            label="Terbang ke Episenter"
                            onClick={() =>
                              onFocusGlobe({
                                id: `eq-${ctx.id}`,
                                latitude: ctx.latitude,
                                longitude: ctx.longitude,
                                altitude: 140_000,
                                label: ctx.title ?? ctx.location ?? label,
                              })
                            }
                          />
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              )
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-xs">
              <p className="text-[10.5px] uppercase tracking-wider text-slate-400">Lokasi Tersering</p>
              <p className="mt-1 font-semibold text-white">
                {eq?.most_frequent_location?.insufficient
                  ? eq.most_frequent_location.message
                  : eq?.most_frequent_location?.formatted_value}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-xs">
              <p className="text-[10.5px] uppercase tracking-wider text-slate-400">Flag Berpotensi Tsunami</p>
              <p className="mt-1 font-semibold text-white">
                {eq?.tsunami_potential?.insufficient
                  ? eq.tsunami_potential.message
                  : eq?.tsunami_potential?.formatted_value}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-xs">
              <p className="text-[10.5px] uppercase tracking-wider text-slate-400">Distribusi MMI Dilaporkan</p>
              {eq?.mmi_distribution?.insufficient ? (
                <p className="mt-1 text-slate-400">{eq.mmi_distribution.message}</p>
              ) : (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {eq.mmi_distribution.items.slice(0, 4).map((m) => (
                    <span key={m.intensity} className="rounded bg-white/10 px-2 py-0.5 text-[10.5px] text-slate-200">
                      {m.intensity} ({m.count})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <InsightMeta insight={eq?.highest_magnitude} fallbackSource="/api/v2/earthquake-tsunami" meta={meta} />
    </div>
  )
}

/* ---------------- STORY 06: Volcano Spotlight ---------------- */
export function StoryVolcano({ data, meta, onFocusGlobe }) {
  const vol = data?.volcano
  const status = vol?.current_official_status
  const hist = vol?.historical_records
  const hv = status?.highest_elevation?.context
  const lv = status?.lowest_elevation?.context

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-rose-300">Story 06 · Sorotan Gunung Api</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          {status?.total_monitored ?? 0} gunung api dalam daftar resmi MAGMA.
        </h2>
        <p className="mt-1 text-xs text-slate-300">{status?.note}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Status Resmi Terkini */}
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            Status Aktivitas Resmi Terkini
          </p>
          {status?.activity_level_distribution?.length > 0 ? (
            <div className="space-y-2">
              {status.activity_level_distribution.map((grp) => (
                <div key={grp.status} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <span className="font-medium text-slate-100">{grp.status}</span>
                  <span className="font-mono font-bold text-accent">{grp.count} gunung api</span>
                </div>
              ))}
            </div>
          ) : (
            <InsufficientBox />
          )}

          <div className="grid gap-2 pt-2 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Elevasi Tertinggi</p>
              <p className="mt-1 font-bold text-white">{status?.highest_elevation?.formatted_value ?? '-'}</p>
              {hv?.latitude !== null && hv?.latitude !== undefined ? (
                <button
                  type="button"
                  onClick={() =>
                    onFocusGlobe({
                      id: `vol-${hv.code}`,
                      latitude: hv.latitude,
                      longitude: hv.longitude,
                      altitude: 60_000,
                      label: `G. ${hv.name} (${hv.elevation_m} mdpl)`,
                    })
                  }
                  className="mt-2 text-[11px] font-semibold text-accent hover:underline"
                >
                  Lihat di Globe 3D →
                </button>
              ) : null}
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Elevasi Terendah</p>
              <p className="mt-1 font-bold text-white">{status?.lowest_elevation?.formatted_value ?? '-'}</p>
              {lv?.latitude !== null && lv?.latitude !== undefined ? (
                <button
                  type="button"
                  onClick={() =>
                    onFocusGlobe({
                      id: `vol-${lv.code}`,
                      latitude: lv.latitude,
                      longitude: lv.longitude,
                      altitude: 60_000,
                      label: `G. ${lv.name} (${lv.elevation_m} mdpl)`,
                    })
                  }
                  className="mt-2 text-[11px] font-semibold text-accent hover:underline"
                >
                  Lihat di Globe 3D →
                </button>
              ) : null}
            </div>
          </div>

          {status?.visual_cameras_total !== null && status?.visual_cameras_total !== undefined ? (
            <p className="text-[11px] text-slate-400">
              Kamera pemantauan visual terdaftar (/volcano/visual):{' '}
              <strong className="text-slate-200">{status.visual_cameras_total}</strong> kamera.
            </p>
          ) : null}
        </div>

        {/* Catatan Historis VEN & VONA */}
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
            Catatan Erupsi (VEN) & VONA Periode Terpilih
          </p>
          {hist?.top_eruption_volcanoes?.length > 0 ? (
            <div className="space-y-2">
              {hist.top_eruption_volcanoes.map((v, idx) => (
                <div key={v.code ?? v.name} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono text-slate-500">#{idx + 1}</span>{' '}
                    <span className="font-semibold text-white">G. {v.name}</span>
                    {v.province ? <span className="ml-1 text-slate-400">· {v.province}</span> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono font-bold text-rose-300">{v.count} VEN</span>
                    {v.latitude !== null && v.longitude !== null ? (
                      <button
                        type="button"
                        onClick={() =>
                          onFocusGlobe({
                            id: `ven-${v.code ?? v.name}`,
                            latitude: v.latitude,
                            longitude: v.longitude,
                            altitude: 60_000,
                            label: `G. ${v.name}`,
                          })
                        }
                        className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-accent hover:border-accent/50"
                      >
                        3D
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <InsufficientBox message="Data tidak mencukupi untuk menghasilkan insight ini" />
          )}

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
            <p className="text-[10.5px] uppercase tracking-wider text-slate-400">
              Notifikasi Penerbangan (VONA Terambil: {hist?.total_vona_retrieved ?? 0})
            </p>
            {hist?.vona_color_distribution?.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {hist.vona_color_distribution.map((c) => (
                  <span key={c.code} className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-slate-200">
                    {c.code}: {c.count}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-slate-500">Belum ada catatan VONA pada periode/halaman ini.</p>
            )}
          </div>
        </div>
      </div>

      <InsightMeta insight={hist?.top_eruption_volcano} fallbackSource="/api/v2/volcano/*" meta={meta} />
    </div>
  )
}

/* ---------------- STORY 07: Ground Movement Facts ---------------- */
export function StoryGroundMovement({ data, meta, onFocusGlobe }) {
  const gm = data?.ground_movement
  const latest = gm?.latest_investigation

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-300">Story 07 · Fakta Gerakan Tanah</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          <AnimatedNumber value={gm?.total_records ?? 0} /> tanggapan gerakan tanah.
        </h2>
      </div>

      {gm?.total_records === 0 ? (
        <InsufficientBox message="Data tidak mencukupi untuk menghasilkan insight ini" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              Wilayah Administratif Paling Sering Tercatat
            </p>
            {gm.top_provinces?.map((p) => (
              <div key={p.region} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                <span className="font-medium text-white">{p.region}</span>
                <span className="font-mono font-bold text-emerald-300">{p.count} laporan</span>
              </div>
            ))}
            {gm.top_regencies?.length > 0 ? (
              <div className="pt-2">
                <p className="mb-1.5 text-[10.5px] uppercase tracking-wider text-slate-400">Kabupaten / Kota Teratas</p>
                <div className="flex flex-wrap gap-1.5">
                  {gm.top_regencies.map((r) => (
                    <span key={`${r.regency}-${r.province}`} className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-200">
                      {r.regency} ({r.count})
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-3">
            {latest ? (
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-xs">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-300">
                  Penyelidikan Terbaru Terpublikasi
                </p>
                <p className="mt-1.5 text-sm font-bold text-white">{latest.title}</p>
                <p className="mt-1 text-slate-300">
                  {[latest.village, latest.district, latest.regency, latest.province].filter(Boolean).join(', ')}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Tanggal: {formatDateTime(latest.event_time_wib)} WIB
                </p>
                {latest.latitude !== null && latest.longitude !== null ? (
                  <div className="mt-2.5">
                    <GlobeJumpButton
                      label="Terbang ke Lokasi"
                      onClick={() =>
                        onFocusGlobe({
                          id: `gm-${latest.id}`,
                          latitude: latest.latitude,
                          longitude: latest.longitude,
                          altitude: 80_000,
                          label: latest.title,
                        })
                      }
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Kelengkapan Atribut Resmi
              </p>
              <p className="mt-1 text-slate-300">{gm.reported_attributes_summary?.note}</p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white/[0.04] p-2">
                  <p className="font-mono text-base font-bold text-white">{gm.reported_attributes_summary?.with_vulnerability_text ?? 0}</p>
                  <p className="text-[10px] text-slate-400">Teks kerentanan</p>
                </div>
                <div className="rounded-lg bg-white/[0.04] p-2">
                  <p className="font-mono text-base font-bold text-white">{gm.reported_attributes_summary?.with_recommendation_text ?? 0}</p>
                  <p className="text-[10px] text-slate-400">Rekomendasi</p>
                </div>
                <div className="rounded-lg bg-white/[0.04] p-2">
                  <p className="font-mono text-base font-bold text-white">{gm.reported_attributes_summary?.with_coordinates ?? 0}</p>
                  <p className="text-[10px] text-slate-400">Berkoordinat</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <InsightMeta insight={gm?.top_region_insight} fallbackSource="/api/v2/ground-movement" meta={meta} />
    </div>
  )
}

/* ---------------- STORY 08: Did You Know? ---------------- */
export function StoryDidYouKnow({ data, meta, onFocusGlobe }) {
  const insights = data?.insights
  const facts = insights?.facts ?? []

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-violet-300">Story 08 · Tahukah Kamu?</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          Fakta menarik langsung dari data MAGMA.
        </h2>
      </div>

      {insights?.insufficient || facts.length === 0 ? (
        <InsufficientBox message={insights?.message} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {facts.map((fact) => (
            <div key={fact.id} className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                    {fact.category}
                  </span>
                  <span className="font-mono text-lg font-extrabold text-white">{fact.headline}</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-100">{fact.fact_text}</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[10.5px] text-slate-400">
                <span>Sumber: {fact.source}</span>
                {fact.focus ? (
                  <GlobeJumpButton
                    label={fact.focus.secondary ? 'Bandingkan di 3D' : 'Lihat di 3D'}
                    onClick={() =>
                      onFocusGlobe({
                        id: fact.id,
                        latitude: fact.focus.latitude,
                        longitude: fact.focus.longitude,
                        altitude: fact.focus.secondary ? 1_800_000 : 120_000,
                        label: fact.focus.label,
                        comparisonLine: fact.focus.secondary
                          ? { from: fact.focus, to: fact.focus.secondary }
                          : null,
                      })
                    }
                  />
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <InsightMeta fallbackSource="Agregasi Lintas Endpoint MAGMA v2" meta={meta} />
    </div>
  )
}

/* ---------------- STORY 09: Your Geohazard Year in Review ---------------- */
export function StoryRecap({ data, meta, onDownloadPng, onPrintPdf, onSelectMapEvent }) {
  const recap = data?.recap
  const [showCoverage, setShowCoverage] = useState(false)

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-accent">Story 09 · Kilas Balik Geohazard</p>
          <h2 className="mt-1.5 text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            GeoFact · Ringkasan Geohazard
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Periode <strong className="text-white">{recap?.period?.label}</strong> · Ringkasan statistik deskriptif resmi MAGMA Open API v2.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadPng}
            className="rounded-xl border border-accent/40 bg-accent/15 px-3.5 py-2 text-xs font-semibold text-accent transition hover:bg-accent/25"
          >
            Unduh Kartu PNG
          </button>
          <button
            type="button"
            onClick={onPrintPdf}
            className="rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
          >
            Cetak / Simpan PDF
          </button>
          <Link
            to="/map"
            className="rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-accent-300"
          >
            Jelajahi Data di Peta 3D
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/10 p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-300">Total Catatan Dianalisis</p>
            <p className="mt-1.5 text-3xl font-extrabold text-white">
              <AnimatedNumber value={recap?.total_records_analyzed ?? 0} />
            </p>
          </div>
          <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-rose-300">Kategori Dominan</p>
            <p className="mt-1.5 text-lg font-extrabold text-white">
              {recap?.dominant_category?.label ?? 'Data belum mencukupi'}
            </p>
            {recap?.dominant_category ? (
              <p className="text-xs text-slate-300">
                {recap.dominant_category.count.toLocaleString('id-ID')} catatan ({recap.dominant_category.percentage}%)
              </p>
            ) : null}
          </div>
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-300">Wilayah Paling Terwakili</p>
            <p className="mt-1.5 text-lg font-extrabold text-white">
              {recap?.most_represented_region?.region ?? 'Data belum mencukupi'}
            </p>
            {recap?.most_represented_region ? (
              <p className="text-xs text-slate-300">
                {recap.most_represented_region.count.toLocaleString('id-ID')} catatan ({recap.most_represented_region.percentage}%)
              </p>
            ) : null}
          </div>
          <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-300">Bulan Catatan Terbanyak</p>
            <p className="mt-1.5 text-lg font-extrabold text-white">
              {recap?.most_active_month?.label ?? 'Data belum mencukupi'}
            </p>
            {recap?.most_active_month ? (
              <p className="text-xs text-slate-300">
                {recap.most_active_month.total.toLocaleString('id-ID')} catatan
              </p>
            ) : null}
          </div>
          {recap?.notable_stat ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:col-span-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                {recap.notable_stat.label}
              </p>
              <p className="mt-1 text-xl font-extrabold text-white">{recap.notable_stat.value}</p>
              {recap.notable_stat.detail ? (
                <p className="text-xs text-slate-300">{recap.notable_stat.detail}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Peta mini 3D distribusi catatan */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-surface-deep">
          <MapPanel
            events={recap?.compact_map_points ?? []}
            onSelectEvent={onSelectMapEvent}
            height="290px"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-200">Ringkasan Cakupan Dataset & Sumber MAGMA</p>
          <button
            type="button"
            onClick={() => setShowCoverage((prev) => !prev)}
            className="text-xs font-semibold text-accent hover:underline"
          >
            {showCoverage ? 'Sembunyikan rincian' : 'Lihat rincian sumber'}
          </button>
        </div>
        {showCoverage ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[11px] text-slate-300">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">Sumber</th>
                  <th className="py-1.5 pr-3">Status</th>
                  <th className="py-1.5 pr-3">Terambil / Total API</th>
                  <th className="py-1.5">Halaman</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {(recap?.dataset_coverage ?? []).map((cov) => (
                  <tr key={cov.key}>
                    <td className="py-1.5 pr-3 font-mono">{cov.source}</td>
                    <td className="py-1.5 pr-3">{cov.status}</td>
                    <td className="py-1.5 pr-3">
                      {cov.retrieved_records !== null ? cov.retrieved_records : '-'}
                      {cov.total_available_api !== null ? ` / ${cov.total_available_api}` : ''}
                    </td>
                    <td className="py-1.5">
                      {cov.pages_fetched !== null ? `${cov.pages_fetched}/${cov.total_pages}` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <InsightMeta fallbackSource={meta?.source} meta={meta} />
    </div>
  )
}
