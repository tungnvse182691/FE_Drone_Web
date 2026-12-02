/**
 * Design Tokens — Single Source of Truth được cấu hình tại tailwind.config.js
 * File này re-export các giá trị để tương thích với tài liệu & hướng dẫn thiết kế.
 */

export const colors = {
  primary: '#C44D0A', // Warm Minimalism action
  primaryDark: '#A83E08',
  brandGold: '#F47C20',
  secondary: '#2D3748', // Slate / Navy
  neutral: '#241D19', // Chữ chính
  surface: '#FFFFFF',
  surfaceAlt: '#FEFAF7', // Nền trang kem sáng
  onPrimary: '#FFFFFF',
  onSurface: '#241D19',
  border: '#EADFD7',
  success: '#25663A',
  warning: '#82510C',
  error: '#9B292A',
  info: '#325A83',
} as const

export const typography = {
  fontSans: 'Roboto, sans-serif',
  fontHeadline: 'Sansation, Roboto, sans-serif',
} as const
