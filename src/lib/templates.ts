/** Reusable business workspace templates (client-safe). */
export type BusinessTemplate = {
  key: string;
  name: string;
  description: string;
  relationship: "owned" | "consultancy" | "client" | "future";
  defaultRole: string;
  folders: string[];
  kpis: { name: string; unit?: string; direction?: "increase" | "decrease" }[];
  hiddenModules: string[];
  confidential: boolean;
};

export const BUSINESS_TEMPLATES: BusinessTemplate[] = [
  {
    key: "physical_ecommerce",
    name: "Physical eCommerce brand",
    description: "Own brand selling physical products: sourcing, inventory, fulfillment, ads, retention.",
    relationship: "owned",
    defaultRole: "Founder & Owner",
    folders: ["Launch", "Product Development", "Procurement & Suppliers", "Inventory & Fulfillment", "Store & CRO", "Paid Advertising", "Creative Strategy", "Email & Retention", "Customer Support", "Financial Performance"],
    kpis: [{ name: "Orders", unit: "orders" }, { name: "Revenue" }, { name: "ROAS", unit: "x" }, { name: "Customer acquisition cost", direction: "decrease" }, { name: "Repeat purchase rate", unit: "%" }],
    hiddenModules: [],
    confidential: false,
  },
  {
    key: "digital_products_ecommerce",
    name: "Digital products eCommerce",
    description: "Downloadable products: catalog building, product pages, ads, SEO, email.",
    relationship: "owned",
    defaultRole: "Founder & Owner",
    folders: ["Brand & Positioning", "Product Research", "Product Development", "Store Development", "Paid Advertising", "Creative Production", "Email & Retention", "SEO & Organic Growth", "Financial Performance"],
    kpis: [{ name: "Products published", unit: "products" }, { name: "Store sessions", unit: "sessions" }, { name: "Conversion rate", unit: "%" }, { name: "Revenue" }],
    hiddenModules: [],
    confidential: false,
  },
  {
    key: "marketing_agency",
    name: "Marketing agency",
    description: "Agency acquisition, delivery, SOPs, team and finance.",
    relationship: "owned",
    defaultRole: "Founder",
    folders: ["Positioning & Offers", "Inbound / SEO", "Outbound Acquisition", "Sales & CRM", "Client Delivery", "Case Studies", "Team Management", "SOPs & Operations", "Financial Systems"],
    kpis: [{ name: "Qualified leads", unit: "leads" }, { name: "Proposals sent", unit: "proposals" }, { name: "Active clients", unit: "clients" }, { name: "Monthly revenue" }],
    hiddenModules: [],
    confidential: false,
  },
  {
    key: "consultancy",
    name: "Consultancy engagement",
    description: "Consulting role: responsibilities, deliverables, initiatives, feedback.",
    relationship: "consultancy",
    defaultRole: "Consultant",
    folders: ["Assigned Responsibilities", "Deliverables", "Proactive Initiatives", "Reporting", "Feedback & Performance"],
    kpis: [{ name: "Deliverables completed on time", unit: "deliverables" }, { name: "Initiatives presented", unit: "initiatives" }],
    hiddenModules: ["finance"],
    confidential: true,
  },
  {
    key: "seo_client",
    name: "SEO client",
    description: "SEO audit, technical fixes, content, links, local SEO and reporting.",
    relationship: "client",
    defaultRole: "SEO",
    folders: ["SEO Audit", "Technical SEO", "Content", "Local SEO", "Links & Citations", "Rank & Lead Tracking", "Monthly Reporting"],
    kpis: [{ name: "Organic sessions", unit: "sessions" }, { name: "Organic inquiries", unit: "inquiries" }, { name: "Top-10 keywords", unit: "keywords" }],
    hiddenModules: ["finance"],
    confidential: true,
  },
  {
    key: "educational_marketing",
    name: "Educational marketing project",
    description: "Program funnels, webinars, enrollment tracking and campaign reporting.",
    relationship: "consultancy",
    defaultRole: "Marketing strategy & execution",
    folders: ["Programs", "Funnels & Landing Pages", "Video & Creative", "Paid Ads", "CRM & Automation", "Webinars", "Enrollment Tracking", "Reporting"],
    kpis: [{ name: "Registrations", unit: "registrations" }, { name: "Enrollments", unit: "enrollments" }, { name: "Cost per lead", direction: "decrease" }],
    hiddenModules: [],
    confidential: true,
  },
  {
    key: "personal_development",
    name: "Personal development",
    description: "A personal growth area: habits, skills, health or learning goals.",
    relationship: "owned",
    defaultRole: "Me",
    folders: ["Goals", "Practice", "Resources", "Reflection"],
    kpis: [],
    hiddenModules: ["finance", "team", "sops", "kpis"],
    confidential: false,
  },
  {
    key: "technology_product",
    name: "Technology product",
    description: "Software / SaaS / app product: discovery, build, launch, growth.",
    relationship: "owned",
    defaultRole: "Founder",
    folders: ["Discovery", "Product Design", "Development", "Launch", "Growth", "Customer Success", "Financial Performance"],
    kpis: [{ name: "Active users", unit: "users" }, { name: "MRR" }, { name: "Churn", unit: "%", direction: "decrease" }],
    hiddenModules: [],
    confidential: false,
  },
  {
    key: "custom",
    name: "Custom business",
    description: "Start blank and shape the workspace yourself.",
    relationship: "owned",
    defaultRole: "Founder",
    folders: [],
    kpis: [],
    hiddenModules: [],
    confidential: false,
  },
];

export function templateByKey(key: string | null | undefined) {
  return BUSINESS_TEMPLATES.find((t) => t.key === key) ?? BUSINESS_TEMPLATES[BUSINESS_TEMPLATES.length - 1];
}
