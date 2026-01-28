import { type FC } from 'react'
import { CheckCircleIcon, ClockIcon, PlayIcon, XCircleIcon } from '@heroicons/react/24/outline'

interface BarcodeStatusBadgeProps {
  status: string
  size?: 'sm' | 'md' | 'lg'
  showIcon?: boolean
}

const statusConfig: Record<string, { label: string; color: string; bgColor: string; icon: FC<{ className?: string }> }> = {
  GENERATED: {
    label: 'Generated',
    color: 'text-gray-800',
    bgColor: 'bg-gray-100',
    icon: ClockIcon
  },
  SCANNED: {
    label: 'Scanned',
    color: 'text-blue-800',
    bgColor: 'bg-blue-100',
    icon: CheckCircleIcon
  },
  IN_PROGRESS: {
    label: 'In Progress',
    color: 'text-yellow-800',
    bgColor: 'bg-yellow-100',
    icon: PlayIcon
  },
  COMPLETED: {
    label: 'Completed',
    color: 'text-green-800',
    bgColor: 'bg-green-100',
    icon: CheckCircleIcon
  },
  ON_PALLET: {
    label: 'On Pallet',
    color: 'text-purple-800',
    bgColor: 'bg-purple-100',
    icon: CheckCircleIcon
  },
  FAILED: {
    label: 'Failed',
    color: 'text-red-800',
    bgColor: 'bg-red-100',
    icon: XCircleIcon
  }
}

const BarcodeStatusBadge: FC<BarcodeStatusBadgeProps> = ({ status, size = 'md', showIcon = true }) => {
  const config = statusConfig[status] || statusConfig.GENERATED
  const Icon = config.icon

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-sm',
    lg: 'px-3 py-1.5 text-base'
  }

  const iconSizeClasses = {
    sm: 'h-3 w-3',
    md: 'h-4 w-4',
    lg: 'h-5 w-5'
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full ${config.bgColor} ${config.color} ${sizeClasses[size]}`}
    >
      {showIcon && <Icon className={iconSizeClasses[size]} />}
      {config.label}
    </span>
  )
}

export default BarcodeStatusBadge
