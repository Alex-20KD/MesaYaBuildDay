/* Configuración pública de MesaYa.
   La anon key es pública por diseño; la seguridad real la aplica RLS en Supabase. */
window.MESAYA_CONFIG = {
  supabaseUrl: "https://skrtwuqrexklonaaliiz.supabase.co",
  supabaseAnonKey:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNrcnR3dXFyZXhrbG9uYWFsaWl6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MTAyMjUsImV4cCI6MjExMjQ4NjIyNX0.lH4topux2k3qe3rCkvALvChIVHurd3YDSudPmFYPPSA",
  restaurantId: "e1de238e-84ed-4cfa-8e1e-1f60072ccc50",
  restaurantSlug: "demo",
  defaultTable: 1,
  currency: "MXN",
  demoStaff: {
    email: "cocina@mesaya.app",
    password: "mesaya2026",
  },
};
