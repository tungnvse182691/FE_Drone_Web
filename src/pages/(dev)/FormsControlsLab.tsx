import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar as CalendarIcon, Layers, Moon, ShieldAlert, Sparkles, Sun, Zap, ArrowRight, CheckCircle2, Trash2 } from 'lucide-react'
import { useThemeStore } from '../../store/themeStore'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { Textarea } from '@/components/arc/textarea/textarea'
import { PasswordField } from '@/components/arc/password-field/password-field'
import { PasswordStrength } from '@/components/arc/password-strength/password-strength'
import { NumberField } from '@/components/arc/number-field/number-field'
import { SearchField } from '@/components/arc/search-field/search-field'
import { ExpandingSearch } from '@/components/arc/expanding-search/expanding-search'
import { InlineEdit } from '@/components/arc/inline-edit/inline-edit'
import { Select } from '@/components/arc/select/select'
import { MultiSelect } from '@/components/arc/multi-select/multi-select'
import { MorphSelect } from '@/components/arc/morph-select/morph-select'
import { Combobox } from '@/components/arc/combobox/combobox'
import { Checkbox } from '@/components/arc/checkbox/checkbox'
import { RadioGroup } from '@/components/arc/radio-group/radio-group'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { Switch } from '@/components/arc/switch/switch'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Calendar } from '@/components/arc/calendar/calendar'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { DateRangePicker, type DateRange } from '@/components/arc/date-range-picker/date-range-picker'
import { TimePicker } from '@/components/arc/time-picker/time-picker'
import { FileDropzone } from '@/components/arc/file-dropzone/file-dropzone'
import { Dialog, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog'
import { Drawer, DrawerContent, DrawerTrigger } from '@/components/arc/drawer/drawer'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/arc/popover/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { FilterToolbar, type FilterChip } from '@/components/arc/filter-toolbar/filter-toolbar'
import { Stepper } from '@/components/arc/stepper/stepper'
import { Accordion } from '@/components/arc/accordion/accordion'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { SplitButton } from '@/components/arc/split-button/split-button'
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph'
import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { IconMorph } from '@/components/arc/icon-morph/icon-morph'
import {
  FormSection,
  RgDatePicker,
  RgInput,
  RgNumberField,
  RgSelect,
  RgTimePicker,
  StickyFormFooter,
} from '../../components/ui/FormControls'

export const FormsControlsLab: React.FC = () => {
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const [reducedMotion, setReducedMotion] = useState(false)

  // Input states
  const [codeValue, setCodeValue] = useState('QL1A-BH-04')
  const [notesValue, setNotesValue] = useState('Kiểm tra rạn nứt mai rùa đoạn Km14+200 – Km15+000.')
  const [pwdValue, setPwdValue] = useState('')
  const [strengthPwd, setStrengthPwd] = useState('RoadGuard#2026')
  const [stepNum, setStepNum] = useState(120)
  const [searchTerm, setSearchTerm] = useState('')
  const [inlineName, setInlineName] = useState('Gói sửa chữa SC-2026-04 (QL1A)')

  // Selection states
  const [srid, setSrid] = useState('32648')
  const [bands, setBands] = useState<string[]>(['SURFACE'])
  const [routeMode, setRouteMode] = useState('MAINLINE')
  const [comboVal, setComboVal] = useState('prj-1')
  const [agree, setAgree] = useState(true)
  const [urgentSwitch, setUrgentSwitch] = useState(false)
  const [verifyMethod, setVerifyMethod] = useState('DRONE')
  const [surveyMode, setSurveyMode] = useState('PERIODIC')
  const [defectChips, setDefectChips] = useState<string[]>(['CRACK', 'POTHOLE'])

  // Date & Time states
  const [calendarDate, setCalendarDate] = useState<Date>(new Date(2026, 11, 5))
  const [pickedDate, setPickedDate] = useState<Date | undefined>(new Date(2026, 11, 10))
  const [pickedRange, setPickedRange] = useState<DateRange | null>({
    start: new Date(2026, 11, 1),
    end: new Date(2026, 11, 15),
  })
  const [pickedTime, setPickedTime] = useState('08:30')

  // Navigation & overlays
  const [activeTab, setActiveTab] = useState('inputs')
  const [filters, setFilters] = useState<FilterChip[]>([
    { id: 'status', label: 'Trạng thái', value: 'ACTIVE' },
  ])
  const [stepIdx, setStepIdx] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogSelectVal, setDialogSelectVal] = useState('32648')
  const [dialogDate, setDialogDate] = useState<Date | undefined>(new Date(2026, 11, 12))
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [iconToggle, setIconToggle] = useState(false)
  const [droppedCount, setDroppedCount] = useState(0)

  // RoadGuard adapter showcase state
  const [rgFilterVal, setRgFilterVal] = useState('')
  const [rgChainage, setRgChainage] = useState('')
  const [rgDateIso, setRgDateIso] = useState('2026-12-05')
  const [rgTimeStr, setRgTimeStr] = useState('09:15')
  const [rgReason, setRgReason] = useState('')

  useEffect(() => {
    if (reducedMotion) document.documentElement.setAttribute('data-reduced-motion', 'true')
    else document.documentElement.removeAttribute('data-reduced-motion')
    return () => {
      document.documentElement.removeAttribute('data-reduced-motion')
    }
  }, [reducedMotion])

  return (
    <div
      data-testid="forms-controls-lab"
      className="min-h-screen bg-[var(--rg-canvas)] text-[var(--rg-text)] pb-24"
    >
      <header className="sticky top-0 z-30 border-b border-[var(--rg-border)] bg-[var(--rg-surface-strong)]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--rg-brand-soft)] text-[var(--accent-ink,#f97316)] border border-[var(--rg-border-strong)]">
                <Layers className="w-4 h-4" />
              </span>
              <h1 className="text-base sm:text-lg font-bold tracking-tight">
                RoadGuard V2 — Wave 4 Forms &amp; Controls Lab
              </h1>
            </div>
            <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">
              UIArc Free (MIT) Showcase · Solar Orange + Mineral Stone (Light) &amp; Obsidian Hybrid (Dark)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/system-lab"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-3 text-xs font-medium text-[var(--rg-text)] hover:bg-[var(--rg-surface-muted)]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>System Lab</span>
            </Link>
            <ArcButton
              variant={theme === 'light' ? 'primary' : 'secondary'}
              size="sm"
              data-testid="lab-theme-light"
              onClick={() => setTheme('light')}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Sáng</span>
            </ArcButton>
            <ArcButton
              variant={theme === 'dark' ? 'primary' : 'secondary'}
              size="sm"
              data-testid="lab-theme-dark"
              onClick={() => setTheme('dark')}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Tối</span>
            </ArcButton>
            <ArcButton
              variant={reducedMotion ? 'primary' : 'secondary'}
              size="sm"
              data-testid="lab-reduced-motion-toggle"
              onClick={() => setReducedMotion((v) => !v)}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{reducedMotion ? 'Giảm CĐ: BẬT' : 'Giảm CĐ: TẮT'}</span>
            </ArcButton>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-8 min-w-0">
        {/* Tabs switching high-level views */}
        <section className="rg-holo-card p-5 space-y-4">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="inputs">1. Trình nhập liệu</TabsTrigger>
              <TabsTrigger value="selection">2. Lựa chọn &amp; Bộ lọc</TabsTrigger>
              <TabsTrigger value="datetime">3. Ngày giờ &amp; Tệp tin</TabsTrigger>
              <TabsTrigger value="overlays">4. Lớp phủ &amp; Xác nhận</TabsTrigger>
            </TabsList>
            <TabsContent value="inputs">
              <p className="text-xs text-[var(--rg-text-secondary)] pt-2">
                Tab 1: Tất cả trường nhập liệu Text, Password, Number, Search, Expanding Search &amp; Inline Edit đang hoạt động với UIArc Motion + focus ring Solar Orange.
              </p>
            </TabsContent>
            <TabsContent value="selection">
              <p className="text-xs text-[var(--rg-text-secondary)] pt-2">
                Tab 2: Radix Select, MultiSelect, MorphSelect, Combobox, Checkbox, Switch, RadioGroup, RadioCards &amp; ChipGroup đồng bộ z-index 75.
              </p>
            </TabsContent>
            <TabsContent value="datetime">
              <p className="text-xs text-[var(--rg-text-secondary)] pt-2">
                Tab 3: Calendar, DatePicker, DateRangePicker, TimePicker (GMT+7 local-safe) &amp; FileDropzone kéo thả tệp tin.
              </p>
            </TabsContent>
            <TabsContent value="overlays">
              <p className="text-xs text-[var(--rg-text-secondary)] pt-2">
                Tab 4: Dialog (z-index 55/56), Drawer, BottomSheet, Popover, Stepper, FilterToolbar, Accordion &amp; Action Feedback Controls.
              </p>
            </TabsContent>
          </Tabs>
        </section>

        {/* Section 1: Text, Number, Password & Search Inputs */}
        <section className="space-y-4">
          <h2 className="text-base font-bold">1. Nhập liệu (Input, Textarea, Password, Number, Search, InlineEdit)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="rg-holo-card p-5 space-y-4">
              <Input
                label="Mã dự án bảo hành"
                value={codeValue}
                onChange={(e) => setCodeValue(e.target.value)}
                description="Định danh duy nhất theo tuyến & tỉnh."
              />
              <Input
                label="Trạng thái lỗi validation"
                defaultValue="INVALID-00"
                error="Mã dự án phải chứa tối thiểu 6 ký tự hợp lệ."
              />
              <Input
                label="Trường chỉ đọc / khóa"
                defaultValue="APPROVED · Đã đóng băng"
                disabled
              />
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <Textarea
                label="Mô tả kỹ thuật hiện trường"
                rows={3}
                value={notesValue}
                onChange={(e) => setNotesValue(e.target.value)}
                description={`${notesValue.length} ký tự đang nhập`}
              />
              <PasswordField
                label="Mật khẩu xác nhận"
                value={pwdValue}
                onChange={(e) => setPwdValue(e.target.value)}
                placeholder="Nhập mật khẩu công vụ"
                messages={{ showPassword: 'Hiện mật khẩu', hidePassword: 'Ẩn mật khẩu' }}
              />
              <PasswordStrength
                label="Tạo mật khẩu mới"
                value={strengthPwd}
                onValueChange={(v) => setStrengthPwd(v)}
                messages={{
                  showPassword: 'Hiện mật khẩu',
                  meterLabel: 'Độ mạnh mật khẩu',
                  noPassword: 'Chưa nhập mật khẩu',
                  rulesLabel: 'Yêu cầu bảo mật',
                  ruleMet: ', đạt',
                  ruleNotMet: ', chưa đạt',
                  remainingPrefix: 'cần thêm ',
                  remainingSuffix: 'ký tự',
                  levels: {
                    tooShort: 'Quá ngắn',
                    weak: 'Yếu',
                    fair: 'Trung bình',
                    good: 'Khá',
                    strong: 'Mạnh',
                  },
                }}
              />
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <NumberField
                label="Cự ly phân đoạn (m)"
                value={stepNum}
                onValueChange={setStepNum}
                min={20}
                max={5000}
                step={20}
                suffix=" m"
                scrub
                description="Hỗ trợ kéo nhãn hoặc bấm +/-."
              />
              <SearchField
                label="Tìm kiếm nhanh hồ sơ"
                value={searchTerm}
                onValueChange={setSearchTerm}
                placeholder="Nhập mã, tuyến hoặc người phụ trách..."
              />
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--rg-text-secondary)] block">
                  ExpandingSearch &amp; InlineEdit
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <ExpandingSearch
                    label="Tìm nhanh"
                    placeholder="Lọc nhanh..."
                    items={[
                      { id: '1', title: 'QL1A Phủ Lý – Ninh Bình', group: 'Tuyến chính' },
                      { id: '2', title: 'QL1A Tránh Vinh', group: 'Tuyến chính' },
                      { id: '3', title: 'Gói SC-2026-04', group: 'Đề xuất' },
                    ]}
                  />
                </div>
                <InlineEdit
                  label="Tên gói đề xuất"
                  value={inlineName}
                  onSave={(next) => setInlineName(next)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Selection & Choices */}
        <section className="space-y-4">
          <h2 className="text-base font-bold">2. Lựa chọn &amp; Bộ lọc (Select, Combobox, MultiSelect, MorphSelect, Switch, RadioCards)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="rg-holo-card p-5 space-y-4">
              <Select
                label="Hệ tọa độ kỹ thuật (CRS)"
                value={srid}
                onValueChange={setSrid}
                options={[
                  { value: '32648', label: 'EPSG:32648 · VN-2000 / UTM Zone 48N' },
                  { value: '32649', label: 'EPSG:32649 · UTM Zone 49N' },
                  { value: '4326', label: 'EPSG:4326 · WGS 84 (Khảo sát tham chiếu)' },
                ]}
              />
              <MultiSelect
                label="Dải khảo sát áp dụng"
                value={bands}
                onValueChange={setBands}
                placeholder="Chọn dải khảo sát..."
                options={[
                  { value: 'SURFACE', label: 'Mặt đường (Surface)' },
                  { value: 'LEFT_EDGE', label: 'Mép trái tuyến' },
                  { value: 'RIGHT_EDGE', label: 'Mép phải tuyến' },
                  { value: 'SHOULDER', label: 'Lề đường' },
                ]}
              />
              <Combobox
                label="Chọn dự án phụ trách"
                value={comboVal}
                onValueChange={setComboVal}
                placeholder="Gõ để tìm dự án..."
                emptyMessage="Không có dự án khớp"
                options={[
                  { value: 'prj-1', label: 'QL1A-BH-01 · Phủ Lý – Ninh Bình' },
                  { value: 'prj-2', label: 'QL1A-BH-02 · Diễn Châu – Bãi Vọt' },
                  { value: 'prj-3', label: 'CT01-BH-05 · Mai Sơn – Quốc lộ 45' },
                ]}
              />
              <MorphSelect
                label="Loại hình tuyến"
                value={routeMode}
                onValueChange={(v) => setRouteMode(v)}
                items={[
                  { value: 'MAINLINE', label: 'Trục chính cao tốc' },
                  { value: 'BRANCH', label: 'Nhánh nút giao' },
                  { value: 'SERVICE', label: 'Đường gom dân sinh' },
                ]}
              />
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <Checkbox
                checked={agree}
                onCheckedChange={(v) => setAgree(Boolean(v))}
                label="Tôi xác nhận đã đối soát đầy đủ ETag máy chủ"
                description="Bắt buộc trước khi khóa tim tuyến."
              />
              <Switch
                checked={urgentSwitch}
                onCheckedChange={setUrgentSwitch}
                label="Bật cảnh báo khẩn cấp Fast-Track"
              />
              <RadioGroup
                label="Phương thức xác minh"
                value={verifyMethod}
                onValueChange={setVerifyMethod}
                options={[
                  { value: 'DRONE', label: 'Bay Drone chụp trực ảnh', description: 'Khớp tọa độ RTK' },
                  { value: 'FIELD', label: 'Kiểm tra trực tiếp hiện trường', description: 'Đo đạc thủ công' },
                  { value: 'EXISTING_EVIDENCE', label: 'Dùng ảnh đã tiếp nhận' },
                ]}
              />
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <RadioCards
                value={surveyMode}
                onValueChange={setSurveyMode}
                layout="list"
                options={[
                  { value: 'BASELINE', label: 'Khảo sát cơ sở (Baseline)', description: 'Lập bản đồ tham chiếu ban đầu' },
                  { value: 'PERIODIC', label: 'Khảo sát định kỳ', description: 'Theo dõi suy giảm bề mặt' },
                  { value: 'AD_HOC', label: 'Khảo sát đột xuất', description: 'Xử lý điểm nứt gãy phát sinh' },
                ]}
              />
              <ChipGroup
                label="Nhóm hư hỏng cần lọc"
                multiple
                value={defectChips}
                onValueChange={setDefectChips}
                options={[
                  { value: 'CRACK', label: 'Nứt rạn mai rùa' },
                  { value: 'POTHOLE', label: 'Ổ gà / Bong bật' },
                  { value: 'RUTTING', label: 'Lún vệt bánh xe' },
                  { value: 'EDGE', label: 'Sạt lề đường' },
                ]}
              />
            </div>
          </div>
        </section>

        {/* Section 3: Date, Time & File Upload */}
        <section className="space-y-4">
          <h2 className="text-base font-bold">3. Lịch, Ngày giờ &amp; Tải tệp tin</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="rg-holo-card p-5 space-y-4">
              <DatePicker
                label="Ngày bàn giao đưa vào sử dụng"
                value={pickedDate}
                onChange={setPickedDate}
                locale="vi-VN"
                showToday
                description="Định dạng địa phương +07:00."
              />
              <DateRangePicker
                label="Khoảng thời gian thống kê"
                value={pickedRange}
                onChange={setPickedRange}
                locale="vi-VN"
                months={1}
              />
              <TimePicker
                label="Giờ cất cánh dự kiến"
                value={pickedTime}
                onChange={setPickedTime}
                format="24h"
                minuteStep={15}
              />
            </div>

            <div className="rg-holo-card p-5 flex justify-center items-start">
              <Calendar
                value={calendarDate}
                onChange={setCalendarDate}
                locale="vi-VN"
                showToday
              />
            </div>

            <div className="rg-holo-card p-5 space-y-3">
              <FileDropzone
                label="Tài liệu kỹ thuật / Biên bản bàn giao"
                description="Kéo thả hoặc nhấn để chọn tệp PDF, GeoJSON hoặc CSV"
                accept=".pdf,.geojson,.json,.csv"
                maxSize={25 * 1024 * 1024}
                note="Tối đa 25 MB · Được quét hash trước khi gửi"
                onFilesChange={(files) => setDroppedCount(files.length)}
              />
              <p className="text-xs text-[var(--rg-text-secondary)]">
                Số tệp đã chọn: <span className="font-mono font-bold">{droppedCount}</span>
              </p>
            </div>
          </div>
        </section>

        {/* Section 4: Overlays, Navigation & Action Controls */}
        <section className="space-y-4">
          <h2 className="text-base font-bold">4. Lớp phủ (z-index 55/56 vs 75), Stepper, Toolbar &amp; Xác nhận hành động</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rg-holo-card p-5 space-y-4">
              <Stepper
                current={stepIdx}
                onStepSelect={setStepIdx}
                steps={[
                  { id: '1', label: 'Tiếp nhận', description: 'Đọc phản ánh' },
                  { id: '2', label: 'Phân loại', description: 'Gán dự án' },
                  { id: '3', label: 'Đề xuất', description: 'Gửi Giám sát' },
                  { id: '4', label: 'Nghiệm thu', description: 'Đóng gói' },
                ]}
              />

              <FilterToolbar
                filters={filters}
                onRemove={(id) => setFilters((old) => old.filter((f) => f.id !== id))}
                onClearAll={() => setFilters([])}
                addFilter={{
                  label: 'Thêm bộ lọc',
                  fields: [
                    { id: 'role', label: 'Vai trò', options: ['SUPERVISOR', 'PROJECT_MANAGER', 'OPERATOR'] },
                    { id: 'severity', label: 'Mức độ', options: ['HIGH', 'CRITICAL', 'MEDIUM'] },
                  ],
                  onAdd: (chip) =>
                    setFilters((old) => [...old.filter((f) => f.id !== chip.id), chip]),
                }}
              />

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                  <DialogTrigger asChild>
                    <ArcButton variant="primary" size="sm" data-testid="lab-open-dialog">
                      Mở Dialog (Kiểm z-index Select + DatePicker)
                    </ArcButton>
                  </DialogTrigger>
                  <DialogContent
                    title="Kiểm thử lớp phủ trong Dialog (z-index 56 vs 75)"
                    description="Menu Select & DatePicker bên trong phải nổi hoàn toàn phía trên Dialog."
                  >
                    <div className="space-y-4">
                      <Select
                        label="Hệ tọa độ kiểm thử"
                        value={dialogSelectVal}
                        onValueChange={setDialogSelectVal}
                        options={[
                          { value: '32648', label: 'UTM Zone 48N (EPSG:32648)' },
                          { value: '32649', label: 'UTM Zone 49N (EPSG:32649)' },
                          { value: '4326', label: 'WGS 84 (EPSG:4326)' },
                        ]}
                      />
                      <DatePicker
                        label="Ngày kiểm thử"
                        value={dialogDate}
                        onChange={setDialogDate}
                        locale="vi-VN"
                      />
                    </div>
                  </DialogContent>
                </Dialog>

                <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
                  <DrawerTrigger asChild>
                    <ArcButton variant="secondary" size="sm">
                      Mở Drawer phải
                    </ArcButton>
                  </DrawerTrigger>
                  <DrawerContent
                    side="right"
                    title="Panel chi tiết dạng Drawer"
                    description="Dùng cho xem nhanh thông tin bên phải màn hình."
                  >
                    <p className="text-xs text-[var(--rg-text-secondary)]">
                      Nội dung chi tiết hồ sơ khiếm khuyết hoặc kiểm toán ETag.
                    </p>
                  </DrawerContent>
                </Drawer>

                <ArcButton variant="secondary" size="sm" onClick={() => setSheetOpen(true)}>
                  Mở BottomSheet (Mobile)
                </ArcButton>
                <BottomSheet
                  open={sheetOpen}
                  onOpenChange={setSheetOpen}
                  title="Tác vụ nhanh trên di động"
                  description="Hỗ trợ vuốt đóng với các điểm dừng detent."
                >
                  <p className="text-xs text-[var(--rg-text-secondary)]">
                    Bố cục tự co dãn theo safe-area trên mobile viewport.
                  </p>
                </BottomSheet>

                <Popover>
                  <PopoverTrigger asChild>
                    <ArcButton variant="ghost" size="sm">
                      <CalendarIcon className="w-3.5 h-3.5" />
                      <span>Popover</span>
                    </ArcButton>
                  </PopoverTrigger>
                  <PopoverContent>
                    <p className="text-xs">
                      Popover dùng chung cho chú thích, trợ giúp nhanh hoặc bộ lọc gọn.
                    </p>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <ActionButton
                  label="Lưu thay đổi"
                  pendingLabel="Đang đồng bộ..."
                  successLabel="Đã lưu ETag"
                  onAction={() => new Promise((r) => setTimeout(r, 350))}
                />
                <SplitButton
                  label="Trình Giám sát"
                  variant="primary"
                  actions={[
                    { label: 'Lưu nháp cục bộ' },
                    { label: 'Xuất hồ sơ PDF A' },
                    { label: 'Hủy hồ sơ nháp', destructive: true },
                  ]}
                />
                <ConfirmMorph
                  label="Đóng băng tim tuyến"
                  icon={<ShieldAlert className="w-3.5 h-3.5" />}
                  confirmLabel="Xác nhận khóa"
                  cancelLabel="Giữ nguyên"
                  onConfirm={() => new Promise((r) => setTimeout(r, 300))}
                />
                <HoldToConfirm
                  label="Giữ để xóa nháp"
                  confirmedLabel="Đã xóa nháp"
                  tone="danger"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onConfirm={() => undefined}
                />
                <Tooltip content="Biểu tượng chuyển đổi trạng thái mượt (IconMorph)">
                  <button
                    type="button"
                    aria-label="Chuyển biểu tượng"
                    onClick={() => setIconToggle((v) => !v)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-strong)]"
                  >
                    <IconMorph name="plus" state={iconToggle} size={18} />
                  </button>
                </Tooltip>
              </div>

              <Accordion
                items={[
                  {
                    title: 'Quy chuẩn Zero Money & Giám sát phê duyệt',
                    content:
                      'Hệ thống chỉ hiển thị diện tích (m²), kích thước (m, cm), khối lượng. Chỉ Giám sát có quyền phê duyệt hoặc từ chối gói sửa chữa.',
                  },
                  {
                    title: 'Component Arc Pro chưa kích hoạt token',
                    content:
                      'Các mục Pro như confirm-popover, undo-toast, avatar-upload, window-range, lens-range, slide-to-confirm hiện ở trạng thái Unavailable (Arc Pro token required).',
                  },
                ]}
              />

              <div className="flex items-center gap-2 text-xs text-[var(--rg-text-secondary)]">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Sẵn sàng cho Batch B Shared Adapters (`FormControls.tsx`).</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: RoadGuard Production Adapters */}
        <section className="space-y-4">
          <h2 className="text-base font-bold">5. RoadGuard Production Adapters (Nullable Number, Empty Sentinel Select, Local +07:00 Dates)</h2>
          <FormSection
            title="Mẫu Form nghiệp vụ RoadGuard"
            subtitle="Minh họa FormSection, RgSelect hỗ trợ value='', RgNumberField giữ nguyên chuỗi rỗng (không ép về 0), RgDatePicker ISO local, StickyFormFooter."
            badge={
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
                Zero Money · +07:00
              </span>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <RgSelect
                label="Trạng thái lọc (hỗ trợ value='')"
                value={rgFilterVal}
                onValueChange={setRgFilterVal}
                options={[
                  { value: '', label: 'Tất cả trạng thái' },
                  { value: 'ACTIVE', label: 'Đang bảo hành' },
                  { value: 'CLOSED', label: 'Đã đóng' },
                ]}
              />
              <RgNumberField
                label="Lý trình bắt đầu (rỗng = null)"
                value={rgChainage}
                onValueChange={setRgChainage}
                unit="m"
                placeholder="Để trống không thành 0"
              />
              <RgDatePicker
                label="Ngày hiệu lực (YYYY-MM-DD local)"
                value={rgDateIso}
                onValueChange={setRgDateIso}
                required
              />
              <RgTimePicker
                label="Giờ kiểm tra (24h)"
                value={rgTimeStr}
                onChange={setRgTimeStr}
                minuteStep={15}
              />
            </div>
            <RgInput
              label="Căn cứ đề xuất kỹ thuật"
              required
              value={rgReason}
              onValueChange={setRgReason}
              placeholder="Ví dụ: Biên bản kiểm tra hiện trường ngày 05/12/2026"
            />
            <StickyFormFooter
              className="!static"
              left={
                <span className="text-xs font-mono text-[var(--rg-text-muted)]">
                  ISO: {rgDateIso || '—'} · Num: {rgChainage === '' ? 'empty' : rgChainage}
                </span>
              }
            >
              <ArcButton variant="secondary" size="sm" onClick={() => { setRgReason(''); setRgChainage('') }}>
                Đặt lại
              </ArcButton>
              <ArcButton variant="primary" size="sm">
                Lưu mẫu
              </ArcButton>
            </StickyFormFooter>
          </FormSection>
        </section>
      </main>
    </div>
  )
}

export default FormsControlsLab
