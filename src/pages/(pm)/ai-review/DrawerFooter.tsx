import React from 'react'

export interface DrawerFooterProps {
  handleClose?: () => void
}

export const DrawerFooter: React.FC<DrawerFooterProps> = ({ handleClose }) => {
  return (
    <div className="p-4 px-6 border-t border-slate-100 bg-slate-50/80 flex items-center justify-end shrink-0">
      <button
        type="button"
        onClick={handleClose}
        className="px-5 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer shadow-2xs"
      >
        Đóng lại
      </button>
    </div>
  )
}
