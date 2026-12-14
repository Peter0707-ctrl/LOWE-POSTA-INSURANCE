import React from 'react'

interface IconProps {
  size?: number
}

const baseProps = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.85,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
})

export const MenuIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg {...baseProps(size)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
)

export const ChevronLeftIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <path d="M15 6l-6 6 6 6" />
  </svg>
)

export const ChevronRightIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export const HomeIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  </svg>
)

export const PackageIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
    <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
  </svg>
)

export const ShieldIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
    <path d="M9.5 12l1.8 1.8 3.5-3.8" />
  </svg>
)

export const CreditCardIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 10h18M7 15h4" />
  </svg>
)

export const AlertCircleIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5M12 16.5h.01" />
  </svg>
)

export const SlidersIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="9" cy="6" r="2" fill="currentColor" />
    <circle cx="15" cy="12" r="2" fill="currentColor" />
    <circle cx="11" cy="18" r="2" fill="currentColor" />
  </svg>
)

export const DocumentIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
)

export const DownloadIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg {...baseProps(size)}>
    <path d="M12 4v11M8 11l4 4 4-4M4 19h16" />
  </svg>
)

export const SearchIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg {...baseProps(size)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
)

export const CheckCircleIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8.5 12.2l2.3 2.3 4.8-5" />
  </svg>
)

export const LockIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
)

export const PrintIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg {...baseProps(size)}>
    <path d="M7 8V4h10v4M7 16H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
    <rect x="7" y="13" width="10" height="7" />
  </svg>
)

export const PlusIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg {...baseProps(size)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const LogOutIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="M16 17l5-5-5-5M21 12H9" />
  </svg>
)

export const XIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg {...baseProps(size)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const UserIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" />
  </svg>
)

export const CameraIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg {...baseProps(size)}>
    <path d="M4 8h3l1.5-2h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" />
    <circle cx="12" cy="14" r="3.5" />
  </svg>
)

export const UsersIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M17.5 14.2c2.2.5 4 2.1 4 4.8" />
  </svg>
)

export const QrCodeIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h1M20 14h1" />
  </svg>
)

export const CalculatorIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M8 7h8M8 12h1M12 12h1M16 12h0M8 16h1M12 16h1M16 16h0" />
  </svg>
)

export const AwardIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <circle cx="12" cy="9" r="5" />
    <path d="M8.5 13.5L7 21l5-2.5L17 21l-1.5-7.5" />
  </svg>
)

export const BarChartIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M4 20h16M7 20v-7M12 20V6M17 20v-10" />
  </svg>
)

export const MessageIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M21 12a8 8 0 0 1-8 8H5l-2 2 1-5a8 8 0 1 1 17-5z" />
    <path d="M8 11h8M8 14.5h5" />
  </svg>
)

export const ScaleIcon: React.FC<IconProps> = ({ size = 17 }) => (
  <svg {...baseProps(size)}>
    <path d="M12 3v18M5 7h14M6 7l-3 6h6l-3-6zM18 7l-3 6h6l-3-6zM8 21h8" />
  </svg>
)
