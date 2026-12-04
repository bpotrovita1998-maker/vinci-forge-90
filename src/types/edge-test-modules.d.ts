// Allow browser-side unit tests to type-check shared edge billing helpers.
// The runtime imports are erased because the helpers use the client only as a type.
declare module "https://esm.sh/@supabase/supabase-js@2" {
  export type SupabaseClient = import("@supabase/supabase-js").SupabaseClient;
}