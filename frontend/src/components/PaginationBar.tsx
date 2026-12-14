import React from 'react'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  page: number
  pageSize: number
  totalItems: number
  onPageChange: (nextPage: number) => void
}

export const PaginationBar: React.FC<Props> = ({
  lang,
  page,
  pageSize,
  totalItems,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  if (totalItems <= pageSize) return null

  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * pageSize + 1
  const end = Math.min(totalItems, safePage * pageSize)

  return (
    <div className="pagination-bar">
      <span className="pagination-meta">
        {lang === 'sw'
          ? `Inaonyesha ${start}–${end} kati ya ${totalItems}`
          : `Showing ${start}–${end} of ${totalItems}`}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          {lang === 'sw' ? '← Nyuma' : '← Prev'}
        </button>
        <span className="pagination-page">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          {lang === 'sw' ? 'Mbele →' : 'Next →'}
        </button>
      </div>
    </div>
  )
}
