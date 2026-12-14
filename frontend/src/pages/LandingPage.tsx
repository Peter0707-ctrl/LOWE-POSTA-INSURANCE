import React, { useState } from 'react'
import {
  CameraIcon,
  CheckCircleIcon,
  LockIcon,
  PackageIcon,
  SearchIcon,
  ShieldIcon,
  XIcon,
} from '../components/Icons'
import { ALL_POSTA_BRANCHES, POSTA_REGIONS, PostaRegion } from '../data/postaBranches'
import { Lang, t } from '../i18n/translations'

interface Props {
  lang: Lang
  onChangeLang: (lang: Lang) => void
  onOpenLogin: () => void
  onTrackSubmit: (trackingId: string) => void
  onVerifySubmit: (policyNo: string) => void
}

export const LandingPage: React.FC<Props> = ({
  lang,
  onChangeLang,
  onOpenLogin,
  onTrackSubmit,
  onVerifySubmit,
}) => {
  const [dockTab, setDockTab] = useState<'track' | 'verify'>('track')
  const [query, setQuery] = useState('')
  const [footerPolicy, setFooterPolicy] = useState('')
  const [heroRegion, setHeroRegion] = useState<PostaRegion | null>(null)
  const [selectedRegionId, setSelectedRegionId] = useState<string>('dar')
  const [zoneFilter, setZoneFilter] = useState<'ALL' | 'Mainland' | 'Zanzibar'>('ALL')
  const [branchSearch, setBranchSearch] = useState('')
  const isSw = lang === 'sw'

  const filteredRegions = POSTA_REGIONS.filter((r) => {
    if (zoneFilter !== 'ALL' && r.zone !== zoneFilter) return false
    if (!branchSearch.trim()) return true
    const q = branchSearch.toLowerCase()
    return (
      r.name.toLowerCase().includes(q) ||
      r.branches.some((b) => b.toLowerCase().includes(q))
    )
  })

  const activeDirRegion =
    filteredRegions.find((r) => r.id === selectedRegionId) ||
    filteredRegions[0] ||
    POSTA_REGIONS[0]

  const handleDockSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = query.trim()
    if (!clean) return
    if (dockTab === 'track') onTrackSubmit(clean)
    else onVerifySubmit(clean)
  }

  const handleFooterVerify = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = footerPolicy.trim()
    if (!clean) return
    onVerifySubmit(clean)
  }

  const steps = isSw
    ? [
        {
          num: '01',
          icon: <CameraIcon size={18} />,
          title: 'Sajili & Picha POSTA',
          desc: 'Chagua mpango wa bima, kubali mkataba, na picha za ufungashaji zinapigwa kabla ya mzigo kuondoka.',
        },
        {
          num: '02',
          icon: <CheckCircleIcon size={18} />,
          title: 'LÖWE Underwriting',
          desc: 'Tathmini ya hatari kwa mipaka ya mamlaka (DUA), uhakiki wa malipo, na cheti cha PDF chenye QR.',
        },
        {
          num: '03',
          icon: <PackageIcon size={18} />,
          title: 'Sticker ya QR & Safari',
          desc: 'Mzigo unabandikwa sticker ya bima yenye QR Code na kufuatiliwa hatua kwa hatua hadi tawi la mwisho.',
        },
        {
          num: '04',
          icon: <ShieldIcon size={18} />,
          title: 'Uhakiki wa QR / OTP',
          desc: 'Mpokeaji anascan QR (au kusaidiwa na afisa wa POSTA) kwa 6-digit OTP kuthibitisha mzigo au kuripoti dai kwa picha.',
        },
      ]
    : [
        {
          num: '01',
          icon: <CameraIcon size={18} />,
          title: 'Book & Photo at POSTA',
          desc: 'Select a coverage plan, accept the digital contract, and capture pre-dispatch packaging photos at the counter.',
        },
        {
          num: '02',
          icon: <CheckCircleIcon size={18} />,
          title: 'LÖWE Underwriting',
          desc: 'Delegated authority risk assessment, reconciled premium confirmation, and instant 2-page PDF/QR certificate.',
        },
        {
          num: '03',
          icon: <PackageIcon size={18} />,
          title: 'QR Sticker & Transit',
          desc: 'An insured parcel label with scannable QR is affixed to the shipment with real-time hub tracking.',
        },
        {
          num: '04',
          icon: <ShieldIcon size={18} />,
          title: 'QR / OTP Counter Sign-Off',
          desc: 'Receiver scans the parcel QR (or uses POSTA Assisted Handover) with a 6-digit OTP to approve or file a photo-backed claim.',
        },
      ]

  return (
    <div className="landing-page">
      {/* Executive Deep Navy Hero (Concept #2) */}
      <section className="landing-hero">
        {/* Distant atmospheric Tanzania Mainland & Zanzibar POSTA nationwide network (fills Hero canvas) */}
        <svg
          className="hero-routes-bg"
          viewBox="68 62 1310 388"
          preserveAspectRatio="xMidYMid meet"
          fill="none"
          aria-label="Tanzania and Zanzibar POSTA Branch Network"
        >
          <defs>
            <filter id="parcelGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Nationwide Tanzania & Zanzibar POSTA transit routes */}
            <path id="rt-dar-dodoma" d="M1132 302 Q 910 274, 685 294" />
            <path id="rt-dar-morogoro" d="M1132 302 Q 1020 300, 905 306" />
            <path id="rt-dar-pwani" d="M1132 302 Q 1085 286, 1038 280" />
            <path id="rt-dar-tanga" d="M1132 302 Q 1122 235, 1098 174" />
            <path id="rt-dar-arusha" d="M1132 302 Q 1005 180, 845 114" />
            <path id="rt-dar-zanzibar" d="M1132 302 Q 1192 292, 1250 282" />
            <path id="rt-zanzibar-pemba-s" d="M1250 282 Q 1256 238, 1252 194" />
            <path id="rt-pemba-s-n" d="M1252 194 Q 1256 168, 1255 142" />
            <path id="rt-zanzibar-znorth" d="M1250 282 Q 1280 258, 1308 240" />
            <path id="rt-zanzibar-zsouth" d="M1250 282 Q 1282 310, 1310 334" />
            <path id="rt-tanga-pemba" d="M1098 174 Q 1178 158, 1255 142" />
            <path id="rt-dar-lindi" d="M1132 302 Q 1082 342, 1030 374" />
            <path id="rt-lindi-mtwara" d="M1030 374 Q 1085 394, 1138 406" />
            <path id="rt-mtwara-ruvuma" d="M1138 406 Q 940 420, 742 404" />
            <path id="rt-morogoro-iringa" d="M905 306 Q 755 338, 602 356" />
            <path id="rt-dodoma-iringa" d="M685 294 Q 642 328, 602 356" />
            <path id="rt-iringa-njombe" d="M602 356 Q 572 382, 545 404" />
            <path id="rt-njombe-ruvuma" d="M545 404 Q 644 416, 742 404" />
            <path id="rt-iringa-mbeya" d="M602 356 Q 508 374, 416 382" />
            <path id="rt-mbeya-songwe" d="M416 382 Q 366 392, 318 396" />
            <path id="rt-songwe-rukwa" d="M318 396 Q 266 392, 215 382" />
            <path id="rt-rukwa-katavi" d="M215 382 Q 186 350, 162 316" />
            <path id="rt-katavi-kigoma" d="M162 316 Q 134 274, 115 232" />
            <path id="rt-dodoma-singida" d="M685 294 Q 600 284, 515 274" />
            <path id="rt-singida-tabora" d="M515 274 Q 395 268, 278 258" />
            <path id="rt-tabora-kigoma" d="M278 258 Q 195 248, 115 232" />
            <path id="rt-tabora-shinyanga" d="M278 258 Q 315 225, 348 192" />
            <path id="rt-shinyanga-mwanza" d="M348 192 Q 345 156, 342 120" />
            <path id="rt-mwanza-geita" d="M342 120 Q 285 136, 230 152" />
            <path id="rt-geita-kagera" d="M230 152 Q 182 130, 135 112" />
            <path id="rt-kagera-kigoma" d="M135 112 Q 118 172, 115 232" />
            <path id="rt-mwanza-mara" d="M342 120 Q 408 106, 472 108" />
            <path id="rt-mwanza-simiyu" d="M342 120 Q 400 138, 455 156" />
            <path id="rt-mara-arusha" d="M472 108 Q 660 88, 845 114" />
            <path id="rt-dodoma-manyara" d="M685 294 Q 712 225, 735 158" />
            <path id="rt-manyara-arusha" d="M735 158 Q 792 132, 845 114" />
            <path id="rt-arusha-kili" d="M845 114 Q 912 114, 978 126" />
            <path id="rt-kili-tanga" d="M978 126 Q 1042 146, 1098 174" />
            <path id="rt-dodoma-mwanza" d="M685 294 Q 505 190, 342 120" />
          </defs>

          {/* Subtle curved inter-regional POSTA corridors */}
          <g className="posta-route-lines" stroke="rgba(164, 206, 238, 0.21)" strokeWidth="1.1" strokeDasharray="4 7">
            <use href="#rt-dar-dodoma" />
            <use href="#rt-dar-morogoro" />
            <use href="#rt-dar-pwani" />
            <use href="#rt-dar-tanga" />
            <use href="#rt-dar-arusha" />
            <use href="#rt-dar-zanzibar" />
            <use href="#rt-zanzibar-pemba-s" />
            <use href="#rt-pemba-s-n" />
            <use href="#rt-zanzibar-znorth" />
            <use href="#rt-zanzibar-zsouth" />
            <use href="#rt-tanga-pemba" />
            <use href="#rt-dar-lindi" />
            <use href="#rt-lindi-mtwara" />
            <use href="#rt-mtwara-ruvuma" />
            <use href="#rt-morogoro-iringa" />
            <use href="#rt-dodoma-iringa" />
            <use href="#rt-iringa-njombe" />
            <use href="#rt-njombe-ruvuma" />
            <use href="#rt-iringa-mbeya" />
            <use href="#rt-mbeya-songwe" />
            <use href="#rt-songwe-rukwa" />
            <use href="#rt-rukwa-katavi" />
            <use href="#rt-katavi-kigoma" />
            <use href="#rt-dodoma-singida" />
            <use href="#rt-singida-tabora" />
            <use href="#rt-tabora-kigoma" />
            <use href="#rt-tabora-shinyanga" />
            <use href="#rt-shinyanga-mwanza" />
            <use href="#rt-mwanza-geita" />
            <use href="#rt-geita-kagera" />
            <use href="#rt-kagera-kigoma" />
            <use href="#rt-mwanza-mara" />
            <use href="#rt-mwanza-simiyu" />
            <use href="#rt-mara-arusha" />
            <use href="#rt-dodoma-manyara" />
            <use href="#rt-manyara-arusha" />
            <use href="#rt-arusha-kili" />
            <use href="#rt-kili-tanga" />
            <use href="#rt-dodoma-mwanza" />
          </g>

          {/* Bi-directional animated glowing parcels (EVERY POSTA sends AND receives) */}
          <g filter="url(#parcelGlow)">
            {[
              { href: '#rt-dar-dodoma', dur: '5.8s', begin: '0s', rev: false },
              { href: '#rt-dar-dodoma', dur: '6.1s', begin: '2.9s', rev: true },
              { href: '#rt-dodoma-mwanza', dur: '6.4s', begin: '1.1s', rev: false },
              { href: '#rt-dodoma-mwanza', dur: '6.0s', begin: '4.1s', rev: true },
              { href: '#rt-dar-arusha', dur: '5.6s', begin: '0.6s', rev: false },
              { href: '#rt-dar-arusha', dur: '5.9s', begin: '3.4s', rev: true },
              { href: '#rt-dar-zanzibar', dur: '3.5s', begin: '0.2s', rev: false },
              { href: '#rt-dar-zanzibar', dur: '3.7s', begin: '1.9s', rev: true },
              { href: '#rt-zanzibar-pemba-s', dur: '3.8s', begin: '1.3s', rev: false },
              { href: '#rt-zanzibar-pemba-s', dur: '4.0s', begin: '3.1s', rev: true },
              { href: '#rt-pemba-s-n', dur: '3.2s', begin: '0.7s', rev: false },
              { href: '#rt-tanga-pemba', dur: '4.3s', begin: '0.9s', rev: true },
              { href: '#rt-dar-lindi', dur: '4.5s', begin: '1.8s', rev: false },
              { href: '#rt-dar-lindi', dur: '4.7s', begin: '4.0s', rev: true },
              { href: '#rt-lindi-mtwara', dur: '3.8s', begin: '0.5s', rev: false },
              { href: '#rt-mtwara-ruvuma', dur: '6.1s', begin: '1.4s', rev: false },
              { href: '#rt-mtwara-ruvuma', dur: '6.3s', begin: '4.4s', rev: true },
              { href: '#rt-morogoro-iringa', dur: '5.1s', begin: '1.6s', rev: false },
              { href: '#rt-morogoro-iringa', dur: '5.3s', begin: '3.9s', rev: true },
              { href: '#rt-iringa-mbeya', dur: '4.6s', begin: '2.4s', rev: false },
              { href: '#rt-iringa-mbeya', dur: '4.8s', begin: '0.3s', rev: true },
              { href: '#rt-songwe-rukwa', dur: '4.2s', begin: '1.0s', rev: false },
              { href: '#rt-katavi-kigoma', dur: '4.4s', begin: '2.7s', rev: true },
              { href: '#rt-singida-tabora', dur: '4.8s', begin: '2.0s', rev: false },
              { href: '#rt-singida-tabora', dur: '5.0s', begin: '4.3s', rev: true },
              { href: '#rt-tabora-kigoma', dur: '4.5s', begin: '0.8s', rev: false },
              { href: '#rt-tabora-kigoma', dur: '4.7s', begin: '3.0s', rev: true },
              { href: '#rt-geita-kagera', dur: '4.0s', begin: '1.5s', rev: false },
              { href: '#rt-geita-kagera', dur: '4.2s', begin: '3.6s', rev: true },
              { href: '#rt-mara-arusha', dur: '6.0s', begin: '2.5s', rev: false },
              { href: '#rt-mara-arusha', dur: '6.2s', begin: '0.4s', rev: true },
              { href: '#rt-kili-tanga', dur: '4.1s', begin: '1.2s', rev: false },
              { href: '#rt-kili-tanga', dur: '4.3s', begin: '3.3s', rev: true },
              { href: '#rt-zanzibar-znorth', dur: '3.6s', begin: '2.1s', rev: true },
              { href: '#rt-zanzibar-zsouth', dur: '3.7s', begin: '0.7s', rev: false },
            ].map((p, idx) => (
              <g key={idx}>
                <circle r={p.rev ? '2.8' : '3.1'} fill={p.rev ? '#B8E0FA' : '#FFFFFF'} opacity="0.88">
                  <animateMotion
                    dur={p.dur}
                    begin={p.begin}
                    repeatCount="indefinite"
                    rotate="auto"
                    calcMode="linear"
                    keyPoints={p.rev ? '1;0' : '0;1'}
                    keyTimes="0;1"
                  >
                    <mpath href={p.href} />
                  </animateMotion>
                </circle>
                <circle r="6" fill={p.rev ? 'rgba(130, 198, 242, 0.26)' : 'rgba(91, 174, 232, 0.30)'}>
                  <animateMotion
                    dur={p.dur}
                    begin={p.begin}
                    repeatCount="indefinite"
                    rotate="auto"
                    calcMode="linear"
                    keyPoints={p.rev ? '1;0' : '0;1'}
                    keyTimes="0;1"
                  >
                    <mpath href={p.href} />
                  </animateMotion>
                </circle>
              </g>
            ))}
          </g>

          {/* All 31 Tanzania Mainland & Zanzibar POSTA Regional Nodes — clickable to inspect all branches */}
          <g className="posta-hub-nodes">
            {POSTA_REGIONS.map((h) => {
              const isSelected = heroRegion?.id === h.id
              return (
                <g
                  key={h.id}
                  transform={`translate(${h.x}, ${h.y})`}
                  className="posta-map-node"
                  onClick={() => {
                    setHeroRegion(h)
                    setSelectedRegionId(h.id)
                  }}
                >
                  <title>{`${h.name} (${h.branches.length} POSTA branches)`}</title>
                  <circle r="15" fill="transparent" />
                  <circle
                    r={h.major ? 9 : 5}
                    stroke={isSelected ? '#FFFFFF' : 'rgba(164, 214, 248, 0.48)'}
                    strokeWidth={isSelected ? '1.6' : '1'}
                  >
                    <animate
                      attributeName="r"
                      from={h.major ? '7' : '4'}
                      to={h.major ? '24' : '14'}
                      dur={h.major ? '3.6s' : '4.4s'}
                      begin={h.delay}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      from={h.major ? '0.56' : '0.42'}
                      to="0"
                      dur={h.major ? '3.6s' : '4.4s'}
                      begin={h.delay}
                      repeatCount="indefinite"
                    />
                  </circle>
                  <circle
                    r={h.major || isSelected ? 12 : 6.5}
                    stroke={isSelected ? '#FFFFFF' : 'rgba(143, 198, 236, 0.25)'}
                    strokeWidth={isSelected ? '1.4' : '0.9'}
                  />
                  <circle
                    r={isSelected ? h.r + 1.4 : h.r}
                    fill={isSelected || h.major ? 'rgba(255, 255, 255, 0.90)' : 'rgba(196, 230, 250, 0.68)'}
                  />
                  <text
                    x={h.dx}
                    y={h.dy}
                    textAnchor="middle"
                    fill={isSelected ? '#FFFFFF' : h.major ? 'rgba(235, 246, 255, 0.78)' : 'rgba(216, 236, 250, 0.60)'}
                    fontSize={h.major || isSelected ? '9.5' : '8.5'}
                    fontFamily="Ubuntu, sans-serif"
                    fontWeight="700"
                    letterSpacing="0.7"
                  >
                    {h.mapLabel}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>

        {/* Interactive Hero Popover showing all POSTA branches of clicked region */}
        {heroRegion && (
          <div className="hero-branch-popover" role="dialog" aria-label={heroRegion.name}>
            <div className="hero-branch-pop-head">
              <div>
                <div className="hero-branch-pop-zone">
                  {heroRegion.zone === 'Zanzibar' ? 'ZANZIBAR POSTA NETWORK' : 'TANZANIA MAINLAND POSTA'}
                </div>
                <strong>
                  {heroRegion.name} ({heroRegion.branches.length} {isSw ? 'Matawi' : 'Branches'})
                </strong>
              </div>
              <button
                type="button"
                className="hero-branch-pop-close"
                onClick={() => setHeroRegion(null)}
                aria-label="Close"
              >
                <XIcon size={14} />
              </button>
            </div>
            <div className="hero-branch-pop-list">
              {heroRegion.branches.map((b) => (
                <span key={b} className="hero-branch-chip">
                  {b}
                </span>
              ))}
            </div>
          </div>
        )}

        <header className="landing-nav">
          <div className="brand-mark">
            <div className="brand-badge" style={{ background: 'var(--secondary)' }}>
              L
            </div>
            <div className="brand-text">
              <span className="brand-wordmark" style={{ color: '#FFFFFF' }}>
                LÖWE LIPCAMS
              </span>
              <span className="brand-sub" style={{ color: '#C2D8E8' }}>
                POSTA × LÖWE INSURANCE
              </span>
            </div>
          </div>

          <nav className="landing-links">
            <a href="#how-it-works">{isSw ? 'Jinsi Inavyofanya Kazi' : 'How It Works'}</a>
            <button
              type="button"
              className="landing-link-btn"
              onClick={() => {
                setDockTab('track')
                document.getElementById('hero-dock')?.scrollIntoView({ behavior: 'smooth' })
              }}
            >
              {isSw ? 'Fuatilia Mzigo' : 'Track Parcel'}
            </button>
            <button
              type="button"
              className="landing-link-btn"
              onClick={() => {
                setDockTab('verify')
                document.getElementById('hero-dock')?.scrollIntoView({ behavior: 'smooth' })
              }}
            >
              {t(lang, 'verify_portal')}
            </button>
          </nav>

          <div className="landing-nav-right">
            <div className="lang-toggle landing-lang-toggle" role="group" aria-label="Language">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => onChangeLang('en')}>
                EN
              </button>
              <button className={lang === 'sw' ? 'active' : ''} onClick={() => onChangeLang('sw')}>
                SW
              </button>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={onOpenLogin}>
              <LockIcon size={14} /> {isSw ? 'Ingia (Watumishi)' : 'Staff Sign In'}
            </button>
          </div>
        </header>

        <div className="landing-hero-inner">
          <h1 className="hero-title" style={{ marginBottom: 0 }}>
            {isSw
              ? 'Bima ya Kuaminika ya Vifurushi na Mizigo Nchini Tanzania'
              : 'Trusted Parcel & Cargo Insurance Across Tanzania'}
          </h1>
        </div>
      </section>

      {/* Overlapping Slim Elongated White Search Bar */}
      <section className="landing-dock-wrap" id="hero-dock">
        <form className="landing-dock-card dock-slim-bar" onSubmit={handleDockSubmit}>
          <div className="dock-tabs dock-tabs-inline" role="tablist" aria-label="Lookup mode">
            <button
              type="button"
              role="tab"
              aria-selected={dockTab === 'track'}
              className={`dock-tab ${dockTab === 'track' ? 'active' : ''}`}
              onClick={() => {
                setDockTab('track')
                setQuery('')
              }}
            >
              <PackageIcon size={14} /> {isSw ? 'Fuatilia Mzigo' : 'Track Parcel'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dockTab === 'verify'}
              className={`dock-tab ${dockTab === 'verify' ? 'active' : ''}`}
              onClick={() => {
                setDockTab('verify')
                setQuery('')
              }}
            >
              <ShieldIcon size={14} /> {isSw ? 'Hakiki Cheti' : 'Verify Policy'}
            </button>
          </div>

          <div className="dock-divider" aria-hidden="true" />

          <input
            className="dock-slim-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              dockTab === 'track'
                ? isSw
                  ? 'Tracking Number au Insurance Ref (mf. TZP2026001045)'
                  : 'Enter Tracking Number or Insurance Ref (e.g. TZP2026001045)'
                : isSw
                ? 'Ingiza Namba ya Cheti (mfano: LIP-2026-000001)'
                : 'Enter Policy Certificate Number (e.g. LIP-2026-000001)'
            }
            required
          />

          <button className="btn btn-primary dock-slim-submit" type="submit">
            <SearchIcon size={14} /> {isSw ? 'Angalia' : 'Check Status'}
          </button>
        </form>
      </section>

      {/* 4-Step Workflow */}
      <section className="landing-section" id="how-it-works">
        <div className="landing-section-head">
          <h2>{isSw ? 'Jinsi LIPCAMS Inavyolinda Mzigo Wako' : 'How LIPCAMS Protects Every Shipment'}</h2>
          <p className="muted">
            {isSw
              ? 'Mtiririko wazi unaolinda mteja, POSTA na bima dhidi ya upotevu, uharibifu na udanganyifu.'
              : 'A transparent chain of custody protecting customers, POSTA branches, and insurers from dispatch to counter release.'}
          </p>
        </div>

        <div className="workflow-grid">
          {steps.map((st) => (
            <div key={st.num} className="card workflow-card">
              <div className="workflow-top">
                <div className="workflow-icon">{st.icon}</div>
                <span className="workflow-num mono">{st.num}</span>
              </div>
              <h3>{st.title}</h3>
              <p className="muted">{st.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Nationwide Tanzania & Zanzibar POSTA Branch Explorer */}
      <section className="landing-section" id="posta-branches">
        <div className="landing-section-head">
          <h2>
            {isSw
              ? 'Mtandao wa Matawi ya POSTA Tanzania & Zanzibar'
              : 'POSTA Branches Across Tanzania & Zanzibar'}
          </h2>
          <p className="muted">
            {isSw
              ? `Mikoa yote ${POSTA_REGIONS.length} na matawi ${ALL_POSTA_BRANCHES.length}+ ya POSTA yaliyounganishwa kutuma na kupokea mizigo yenye bima. Bofya mkoa wowote kuona matawi yake.`
              : `All ${POSTA_REGIONS.length} regions and ${ALL_POSTA_BRANCHES.length}+ POSTA branches connected nationwide to send and receive insured parcels. Click any region to view its branches.`}
          </p>
        </div>

        <div className="card branch-explorer-card">
          <div className="branch-explorer-top">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['ALL', isSw ? `Yote (${POSTA_REGIONS.length})` : `All Regions (${POSTA_REGIONS.length})`],
                  ['Mainland', isSw ? 'Tanzania Bara (26)' : 'Tanzania Mainland (26)'],
                  ['Zanzibar', isSw ? 'Zanzibar (Unguja & Pemba)' : 'Zanzibar (Unguja & Pemba)'],
                ] as const
              ).map(([z, lbl]) => (
                <button
                  key={z}
                  type="button"
                  className={`btn btn-sm ${zoneFilter === z ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setZoneFilter(z)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <input
              style={{ maxWidth: 270 }}
              value={branchSearch}
              onChange={(e) => setBranchSearch(e.target.value)}
              placeholder={isSw ? 'Tafuta mkoa au tawi (mf. Kariakoo, Wete)...' : 'Search region or branch (e.g. Kariakoo, Wete)...'}
            />
          </div>

          <div className="branch-region-pills">
            {filteredRegions.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`region-pill ${activeDirRegion?.id === r.id ? 'active' : ''}`}
                onClick={() => setSelectedRegionId(r.id)}
              >
                <span>{r.name}</span>
                <span className="region-pill-count">{r.branches.length}</span>
              </button>
            ))}
          </div>

          {activeDirRegion && (
            <div className="branch-detail-panel">
              <div className="branch-detail-head">
                <div>
                  <h3>
                    {activeDirRegion.name} — {activeDirRegion.branches.length}{' '}
                    {isSw ? 'Matawi ya POSTA' : 'POSTA Branches'}
                  </h3>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {activeDirRegion.zone === 'Zanzibar'
                      ? isSw
                        ? 'Zanzibar · Kila tawi linatuma na kupokea mizigo yenye bima ya LIPCAMS'
                        : 'Zanzibar Archipelago · Every branch sends & receives LIPCAMS-insured parcels'
                      : isSw
                      ? 'Tanzania Bara · Kila tawi linatuma na kupokea mizigo yenye bima ya LIPCAMS'
                      : 'Tanzania Mainland · Every branch sends & receives LIPCAMS-insured parcels'}
                  </div>
                </div>
                <span className="pill Approved">{isSw ? 'Tuma & Pokea' : 'Send & Receive'}</span>
              </div>
              <div className="branch-chips-grid">
                {activeDirRegion.branches.map((br) => (
                  <div key={br} className="branch-item-chip">
                    <span className="branch-dot" aria-hidden="true" />
                    <span>{br}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Spacious Executive Footer (Aisle-Inspired Layout in #183B56 / #246B9E / #FFFFFF) */}
      <footer className="aisle-footer">
        <div className="aisle-footer-inner">
          {/* Top-Left Minimalist Outlined Input Strip */}
          <div className="aisle-top-input-wrap">
            <label htmlFor="footer-verify-input" className="aisle-input-label">
              {isSw ? 'Hakiki cheti cha bima papo hapo' : 'Verify an insurance certificate instantly'}
            </label>
            <form className="aisle-input-form" onSubmit={handleFooterVerify}>
              <input
                id="footer-verify-input"
                type="text"
                value={footerPolicy}
                onChange={(e) => setFooterPolicy(e.target.value)}
                placeholder={isSw ? 'Namba ya Cheti (mf. LIP-2026-000001)' : 'Policy Number (e.g. LIP-2026-000001)'}
              />
              <button type="submit" aria-label={isSw ? 'Hakiki Cheti' : 'Verify Policy'}>
                →
              </button>
            </form>
          </div>

          {/* Spacious 4-Column Main Band */}
          <div className="aisle-main-grid">
            {/* Col 1: Bold Iconic Wordmark */}
            <div className="aisle-brand-col">
              <div className="aisle-big-wordmark">lipcams</div>
            </div>

            {/* Col 2: Public Links */}
            <ul className="aisle-link-col">
              <li>
                <a href="#how-it-works">{isSw ? 'Jinsi Inavyofanya Kazi' : 'How It Works'}</a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setDockTab('track')
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  {isSw ? 'Fuatilia Mzigo' : 'Track Insured Parcel'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setDockTab('verify')
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                >
                  {isSw ? 'Hakiki Cheti cha Bima' : 'Verify Certificate'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'Matawi ya POSTA' : 'POSTA Branches'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'Msaada kwa Wateja' : 'Customer Support'}
                </button>
              </li>
            </ul>

            {/* Col 3: Institutional Portals */}
            <ul className="aisle-link-col">
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'POSTA Counter Portal' : 'POSTA Counter Portal'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'LÖWE Underwriting' : 'LÖWE Underwriting'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'Madai ya Bima (Claims)' : 'Claims Register'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'Fedha & Kamisheni' : 'Finance & Settlement'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin}>
                  {isSw ? 'Ingia (Watumishi)' : 'Staff Portal Sign In'}
                </button>
              </li>
            </ul>

            {/* Col 4: Monochrome Certification Emblem & Mandate */}
            <div className="aisle-cert-col">
              <div className="aisle-cert-row">
                <div className="aisle-cert-seal" aria-hidden="true">
                  <span className="aisle-seal-top">Certified</span>
                  <div className="aisle-seal-circle">L</div>
                  <span className="aisle-seal-bottom">LÖWE × POSTA</span>
                </div>
                <p className="aisle-cert-text">
                  {isSw
                    ? 'Mfumo rasmi wa bima ya vifurushi na mizigo unaokidhi viwango vya udhibiti wa TIRA nchini Tanzania.'
                    : 'This platform delivers regulated transit cover in partnership with Tanzania Posts Corporation (POSTA).'}
                </p>
              </div>
              <p className="aisle-cert-footnote">
                {isSw
                  ? 'Makao Makuu: Dar es Salaam, Jamhuri ya Muungano wa Tanzania. Akaunti za wafanyakazi hutolewa na Administrators pekee.'
                  : 'Headquartered in Dar es Salaam, United Republic of Tanzania. Authorized staff accounts are provisioned exclusively by Administrators.'}
              </p>
            </div>
          </div>

          {/* Centered Monochrome Icons & Plain-Text Powered by Crest */}
          <div className="aisle-bottom-center">
            <div className="aisle-social-row" aria-label="LIPCAMS quick channels">
              <button
                type="button"
                className="aisle-icon-btn"
                title={isSw ? 'Fuatilia Mzigo' : 'Track Parcel'}
                onClick={() => {
                  setDockTab('track')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                <PackageIcon size={16} />
              </button>
              <button
                type="button"
                className="aisle-icon-btn"
                title={isSw ? 'Hakiki Cheti' : 'Verify Policy'}
                onClick={() => {
                  setDockTab('verify')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                <ShieldIcon size={16} />
              </button>
              <button
                type="button"
                className="aisle-icon-btn"
                title={isSw ? 'Ingia Watumishi' : 'Staff Sign In'}
                onClick={onOpenLogin}
              >
                <LockIcon size={16} />
              </button>
            </div>

            <div className="aisle-credit-line">
              <span>&copy; {new Date().getFullYear()} LÖWE Insurance Agency · LIPCAMS</span>
              <span className="aisle-dot">·</span>
              <span className="aisle-powered-text">
                Powered by <strong>Crest</strong>
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
