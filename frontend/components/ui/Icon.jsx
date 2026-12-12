'use client';
import { useState } from 'react';
// One icon pack for the whole app: Phosphor (open source, MIT), duotone by default so icons read as friendly
// filled shapes on a cheap phone screen, not thin generic lines. Old Lucide names keep working through PH.
import { icons } from 'lucide-react';
import {
  AddressBook as PAddressBook, ArrowBendLeftUp as PArrowBendLeftUp, ArrowBendRightUp as PArrowBendRightUp, ArrowBendUpLeft as PArrowBendUpLeft, ArrowBendUpRight as PArrowBendUpRight, ArrowClockwise as PArrowClockwise, ArrowCounterClockwise as PArrowCounterClockwise, ArrowDownLeft as PArrowDownLeft, ArrowLeft as PArrowLeft, ArrowRight as PArrowRight, ArrowSquareOut as PArrowSquareOut, ArrowUp as PArrowUp, ArrowUpLeft as PArrowUpLeft, ArrowUpRight as PArrowUpRight, ArrowsClockwise as PArrowsClockwise, Backspace as PBackspace, Bank as PBank, Barcode as PBarcode, Basket as PBasket, Bell as PBell, BellRinging as PBellRinging, Bicycle as PBicycle, BookOpen as PBookOpen, Bread as PBread, Bug as PBug, Buildings as PBuildings, Bus as PBus, Calculator as PCalculator, CalendarBlank as PCalendarBlank, CalendarCheck as PCalendarCheck, Camera as PCamera, CameraSlash as PCameraSlash, CaretDown as PCaretDown, CaretLeft as PCaretLeft, CaretRight as PCaretRight, CaretUp as PCaretUp, ChatCircle as PChatCircle, ChatCircleText as PChatCircleText, Check as PCheck, Clock as PClock, ClockCounterClockwise as PClockCounterClockwise, CloudArrowUp as PCloudArrowUp, CloudSlash as PCloudSlash, Coffee as PCoffee, Coins as PCoins, Confetti as PConfetti, CookingPot as PCookingPot, Copy as PCopy, Crosshair as PCrosshair, CurrencyInr as PCurrencyInr, Cylinder as PCylinder, DeviceMobile as PDeviceMobile, Disc as PDisc, DownloadSimple as PDownloadSimple, Drop as PDrop, Envelope as PEnvelope, Eye as PEye, Fire as PFire, FirstAidKit as PFirstAidKit, FloppyDisk as PFloppyDisk, Footprints as PFootprints, GasPump as PGasPump, Gear as PGear, Gift as PGift, GraduationCap as PGraduationCap, Hand as PHand, HandCoins as PHandCoins, Headphones as PHeadphones, Heart as PHeart, Hourglass as PHourglass, House as PHouse, Image as PImage, Images as PImages, Info as PInfo, Jar as PJar, Key as PKey, Keyboard as PKeyboard, Lightning as PLightning, List as PList, Lock as PLock, MagnifyingGlass as PMagnifyingGlass, MagnifyingGlassMinus as PMagnifyingGlassMinus, MapPin as PMapPin, MapPinLine as PMapPinLine, MapTrifold as PMapTrifold, Megaphone as PMegaphone, Microphone as PMicrophone, MicrophoneSlash as PMicrophoneSlash, Minus as PMinus, Money as PMoney, NavigationArrow as PNavigationArrow, Newspaper as PNewspaper, Package as PPackage, PaperPlaneTilt as PPaperPlaneTilt, Path as PPath, Pause as PPause, PencilRuler as PPencilRuler, PencilSimple as PPencilSimple, Percent as PPercent, Phone as PPhone, PhoneCall as PPhoneCall, PhoneDisconnect as PPhoneDisconnect, PhoneIncoming as PPhoneIncoming, Pill as PPill, Plant as PPlant, Play as PPlay, Plus as PPlus, Printer as PPrinter, QrCode as PQrCode, Question as PQuestion, Radio as PRadio, RadioButton as PRadioButton, Receipt as PReceipt, Scales as PScales, Scan as PScan, Share as PShare, ShareNetwork as PShareNetwork, Shield as PShield, ShoppingCart as PShoppingCart, SignOut as PSignOut, Sparkle as PSparkle, SpeakerHigh as PSpeakerHigh, SpeakerSlash as PSpeakerSlash, SpinnerGap as PSpinnerGap, SquaresFour as PSquaresFour, Star as PStar, Storefront as PStorefront, Tag as PTag, ThumbsUp as PThumbsUp, Timer as PTimer, Trash as PTrash, Tray as PTray, Tree as PTree, TrendDown as PTrendDown, TrendUp as PTrendUp, Truck as PTruck, UploadSimple as PUploadSimple, User as PUser, Users as PUsers, Wall as PWall, Wallet as PWallet, Warning as PWarning, Waveform as PWaveform, Wrench as PWrench, X as PX,
} from '@phosphor-icons/react';
import { ItemArt, hasArt } from './ItemArt';

const PH = {
  ArrowDownLeft: PArrowDownLeft,
  ArrowLeft: PArrowLeft,
  ArrowRight: PArrowRight,
  ArrowUp: PArrowUp,
  ArrowUpLeft: PArrowUpLeft,
  ArrowUpRight: PArrowUpRight,
  AudioLines: PWaveform,
  BadgePercent: PPercent,
  Banknote: PMoney,
  Bell: PBell,
  BellRing: PBellRinging,
  Bike: PBicycle,
  BookOpen: PBookOpen,
  BookUser: PAddressBook,
  BrickWall: PWall,
  Bug: PBug,
  Building2: PBuildings,
  Bus: PBus,
  Calculator: PCalculator,
  Camera: PCamera,
  CameraOff: PCameraSlash,
  Check: PCheck,
  ChevronDown: PCaretDown,
  ChevronRight: PCaretRight,
  ChevronUp: PCaretUp,
  CalendarCheck: PCalendarCheck,
  ChevronLeft: PCaretLeft,
  CircleDot: PRadioButton,
  CircleHelp: PQuestion,
  Clock: PClock,
  CloudOff: PCloudSlash,
  CloudUpload: PCloudArrowUp,
  Container: PJar,
  CookingPot: PCookingPot,
  CornerLeftUp: PArrowBendLeftUp,
  CornerRightUp: PArrowBendRightUp,
  CornerUpLeft: PArrowBendUpLeft,
  CornerUpRight: PArrowBendUpRight,
  Croissant: PBread,
  Cross: PFirstAidKit,
  CupSoda: PCoffee,
  Cylinder: PCylinder,
  Delete: PBackspace,
  Disc: PDisc,
  Droplets: PDrop,
  ExternalLink: PArrowSquareOut,
  Eye: PEye,
  Footprints: PFootprints,
  Fuel: PGasPump,
  Hand: PHand,
  History: PClockCounterClockwise,
  Images: PImages,
  Image: PImage,
  Inbox: PTray,
  KeyRound: PKey,
  Keyboard: PKeyboard,
  Landmark: PBank,
  LayoutGrid: PSquaresFour,
  List: PList,
  LocateFixed: PCrosshair,
  Mail: PEnvelope,
  Map: PMapTrifold,
  MapPin: PMapPin,
  MapPinOff: PMapPin,
  MapPinned: PMapPinLine,
  Megaphone: PMegaphone,
  MessageSquare: PChatCircle,
  MessageSquareText: PChatCircleText,
  Mic: PMicrophone,
  MicOff: PMicrophoneSlash,
  Milk: PDrop,
  Minus: PMinus,
  Navigation: PNavigationArrow,
  Navigation2: PNavigationArrow,
  Newspaper: PNewspaper,
  Package: PPackage,
  PackageCheck: PPackage,
  PackageMinus: PPackage,
  PackagePlus: PPackage,
  PartyPopper: PConfetti,
  Pause: PPause,
  PencilRuler: PPencilRuler,
  Phone: PPhone,
  PhoneCall: PPhoneCall,
  PhoneIncoming: PPhoneIncoming,
  PhoneOff: PPhoneDisconnect,
  Pill: PPill,
  Play: PPlay,
  Plus: PPlus,
  Printer: PPrinter,
  QrCode: PQrCode,
  Radio: PRadio,
  ReceiptText: PReceipt,
  Receipt: PReceipt,
  RefreshCw: PArrowsClockwise,
  RotateCw: PArrowClockwise,
  Route: PPath,
  Save: PFloppyDisk,
  School: PGraduationCap,
  Search: PMagnifyingGlass,
  SearchX: PMagnifyingGlassMinus,
  Send: PPaperPlaneTilt,
  Share: PShare,
  Share2: PShareNetwork,
  Shield: PShield,
  ShoppingBasket: PBasket,
  Smartphone: PDeviceMobile,
  Sparkles: PSparkle,
  Sprout: PPlant,
  Store: PStorefront,
  Trash2: PTrash,
  Trash: PTrash,
  Trees: PTree,
  TriangleAlert: PWarning,
  Truck: PTruck,
  Undo2: PArrowCounterClockwise,
  User: PUser,
  Wallet: PWallet,
  Wrench: PWrench,
  Zap: PLightning,
  Loader2: PSpinnerGap,
  X: PX,
  House: PHouse,
  HandCoins: PHandCoins,
  Scale: PScales,
  Tag: PTag,
  Gift: PGift,
  Percent: PPercent,
  Pencil: PPencilSimple,
  Info: PInfo,
  Lock: PLock,
  Users: PUsers,
  Star: PStar,
  TrendingUp: PTrendUp,
  TrendingDown: PTrendDown,
  Flame: PFire,
  Timer: PTimer,
  CalendarDays: PCalendarBlank,
  Copy: PCopy,
  Download: PDownloadSimple,
  Upload: PUploadSimple,
  Settings: PGear,
  LogOut: PSignOut,
  Volume2: PSpeakerHigh,
  VolumeX: PSpeakerSlash,
  Headphones: PHeadphones,
  ScanLine: PScan,
  Barcode: PBarcode,
  ShoppingCart: PShoppingCart,
  Coins: PCoins,
  IndianRupee: PCurrencyInr,
  Hourglass: PHourglass,
  ThumbsUp: PThumbsUp,
  Heart: PHeart,
  Box: PPackage,
};
const ALIAS = { bandage: 'Cross', pipe: 'Cylinder', tape: 'Disc', salt: 'Container', bug: 'Bug', 'cup-soda': 'CupSoda', 'brick-wall': 'BrickWall' };
const pascal = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

/** Icon by Lucide-style name (kebab or Pascal). strokeWidth >= 2.3 means "selected" and draws the filled version. */
export function Icon({ name, size = 20, className = '', strokeWidth = 2, weight, ...rest }) {
  if (hasArt(name)) return <ItemArt icon={name} size={Math.round(size * 1.35)} className={className} />; // catalogue item pictures
  const key = name ? (ALIAS[name] || (name.includes('-') || name[0] === name[0].toLowerCase() ? pascal(name) : name)) : 'Package';
  const P = PH[key];
  if (P) {
    const w = weight || (strokeWidth >= 2.3 ? 'fill' : size <= 16 ? 'bold' : 'duotone');
    return <P size={size} weight={w} className={className} {...rest} />;
  }
  const C = icons[key] || icons.Package;
  return <C size={size} strokeWidth={strokeWidth} className={className} {...rest} />;
}

// When an item has no real photo yet, a plain icon that says what kind of thing it is (never a drawn picture).
const KIND = [
  [/milk|curd|ghee|(^|[^c])oil|water|juice|liquid|sanitizer/, 'Droplets'], [/mosquito|coil|agarbatti|candle|match/, 'Flame'], [/bulb|tube|led|switch|plug|wire|extension|fan|socket/, 'Zap'],
  [/pipe|elbow|tap|valve|pvc/, 'Cylinder'], [/tablet|syrup|paracetamol|medicine|ors|bandage|cotton|thermometer/, 'Pill'],
  [/pen|pencil|notebook|book|eraser|geometry|marker/, 'PencilRuler'], [/bread|bun|puff|cake|pastry|biscuit|parle|cookie|rusk/, 'Croissant'],
  [/urea|seed|fertili|dap|pesticide/, 'Sprout'], [/cooker|plate|tumbler|pot|vessel|kadai|bucket|lota|chombu|lamp|tiffin|thali|deepa|tawa|bowl/, 'CookingPot'],
  [/soap|paste|shampoo|surf|detergent|vim/, 'Sparkles'], [/screw|hammer|nail|tool|cement|tape/, 'Wrench'],
];
function kindIcon(icon = '') {
  const k = String(icon).replace(/^art:/, '').toLowerCase();
  for (const [re, n] of KIND) if (re.test(k)) return n;
  return 'ShoppingBasket';
}

/** A catalogue item: its real photo when it has one (pass `id`), else a plain icon of its kind. */
export function ItemIcon({ icon, id, size = 40, className = '' }) {
  const [bad, setBad] = useState(false);
  if (id && !bad) {
    return <img src={`/api/itemphoto/${id}`} alt="" loading="lazy" onError={() => setBad(true)}
      style={{ width: size, height: size }} className={`rounded-[10px] bg-white object-contain ${className}`} />;
  }
  const name = !icon || String(icon).startsWith('art:') || hasArt(icon) ? kindIcon(icon) : icon;
  return <Icon name={name} size={Math.round(size * 0.55)} className={className} />;
}

/** The shop's own signboard photo if it has one; otherwise its kind of shop as a plain icon. Never drawn art. */
export function ShopPic({ id, icon = 'Store', size = 40, className = '' }) {
  const [bad, setBad] = useState(false);
  if (id && !bad) {
    return <img src={`/api/shopphoto/${id}`} alt="" loading="lazy" onError={() => setBad(true)}
      style={{ width: size, height: size }} className={`rounded-[12px] object-cover ${className}`} />;
  }
  return <Icon name={icon} size={Math.round(size * 0.55)} className={className} />;
}
