export interface Variant {
  id: string;
  sku: string;
  size: string | null;
  color: string | null;
  colorHex: string | null;
  basePrice: number;
  price: number;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  brand: string | null;
  tags: string[];
  attributes: Record<string, string>;
  featured: boolean;
  category: { id: string; name: string; slug: string } | null;
  images: { url: string; alt: string | null }[];
  variants: Variant[];
  price: number;
  comparePrice: number | null;
  discountPercent: number;
  inStock: boolean;
  createdAt: string;
}

export interface ProductList {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  productCount: number;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  featured: boolean;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string | null;
  image: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  placement: 'HERO' | 'STRIP' | 'PROMO';
}

export interface Campaign {
  id: string;
  name: string;
  slug: string;
  title: string;
  body: string;
  image: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  couponCode: string | null;
  collection: { slug: string; name: string } | null;
  endsAt: string | null;
}

export interface FilterFacets {
  sizes: string[];
  colors: { name: string; hex: string | null }[];
  price: { min: number; max: number };
  groups: { key: string; name: string; options: string[] }[];
}

export interface PublicSettings {
  store: {
    name: string;
    tagline: string;
    email: string;
    phone: string;
    whatsapp: string;
    instagram: string;
    address: string;
    announcement: string;
    pickupEnabled: boolean;
    pickupAddress: string;
  };
  payments: {
    wompi: boolean;
    addi: boolean;
    cod: boolean;
    transfer: boolean;
    addiMin: number;
    addiMax: number;
    codMax: number;
    transferInstructions: string;
  };
  wheel?: { enabled: boolean; minPurchase: number };
  whatsapp?: { notify: boolean };
  home?: { design: 'classic' | 'rack' };
  returns?: { enabled: boolean; windowDays: number };
  newsletter: { enabled: boolean; title: string; subtitle: string; couponType: string; couponValue: number };
}

export interface QuoteLine {
  variantId: string;
  productId: string;
  name: string;
  sku: string;
  size: string | null;
  color: string | null;
  image: string | null;
  unitPrice: number;
  basePrice: number;
  qty: number;
  lineTotal: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  coupon: { code: string; type: string; description: string | null } | null;
  freeShipping: boolean;
  eta: string | null;
  shippingAvailable: boolean;
  couponError?: string;
  shippingError?: string;
  issues: string[];
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  roleName: string | null;
  isStaff: boolean;
  permissions: string[];
}

export interface PublicOrder {
  publicId: string;
  number: number;
  status: 'PENDING' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';
  paymentMethod: 'WOMPI' | 'ADDI' | 'COD' | 'TRANSFER';
  paymentStatus: 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';
  name: string;
  email: string;
  shipMethod: 'DELIVERY' | 'PICKUP';
  shipDepartment: string | null;
  shipCity: string | null;
  shipAddress: string | null;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode: string | null;
  trackingNumber: string | null;
  carrier: string | null;
  createdAt: string;
  transferInstructions?: string;
  items: { name: string; size: string | null; color: string | null; image: string | null; unitPrice: number; qty: number }[];
}
