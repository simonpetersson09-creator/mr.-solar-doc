export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      app_events: {
        Row: {
          app_version: string | null
          country: string | null
          created_at: string
          detail: string | null
          device_id: string
          event: string
          id: string
          language: string | null
          platform: string | null
          step: number | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          country?: string | null
          created_at?: string
          detail?: string | null
          device_id: string
          event: string
          id?: string
          language?: string | null
          platform?: string | null
          step?: number | null
        }
        Update: {
          app_version?: string | null
          country?: string | null
          created_at?: string
          detail?: string | null
          device_id?: string
          event?: string
          id?: string
          language?: string | null
          platform?: string | null
          step?: number | null
        }
        Relationships: []
      }
      calculations: {
        Row: {
          access_token: string
          apple_environment: string | null
          apple_original_transaction_id: string | null
          apple_transaction_id: string | null
          created_at: string
          device_id: string
          failure_reason: string | null
          google_order_id: string | null
          google_purchase_token: string | null
          id: string
          last_revision_at: string | null
          price_amount: number | null
          price_currency: string | null
          product_id: string | null
          purchased_at: string | null
          revisions_used: number
          status: string
          store: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string
          apple_environment?: string | null
          apple_original_transaction_id?: string | null
          apple_transaction_id?: string | null
          created_at?: string
          device_id: string
          failure_reason?: string | null
          google_order_id?: string | null
          google_purchase_token?: string | null
          id?: string
          last_revision_at?: string | null
          price_amount?: number | null
          price_currency?: string | null
          product_id?: string | null
          purchased_at?: string | null
          revisions_used?: number
          status?: string
          store?: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          apple_environment?: string | null
          apple_original_transaction_id?: string | null
          apple_transaction_id?: string | null
          created_at?: string
          device_id?: string
          failure_reason?: string | null
          google_order_id?: string | null
          google_purchase_token?: string | null
          id?: string
          last_revision_at?: string | null
          price_amount?: number | null
          price_currency?: string | null
          product_id?: string | null
          purchased_at?: string | null
          revisions_used?: number
          status?: string
          store?: string
          updated_at?: string
        }
        Relationships: []
      }
      premium_subscriptions: {
        Row: {
          apple_environment: string | null
          apple_original_transaction_id: string
          apple_transaction_id: string | null
          auto_renew: boolean
          created_at: string
          device_id: string
          expires_at: string | null
          google_purchase_token: string | null
          id: string
          last_checked_at: string
          product_id: string
          revoked_at: string | null
          status: string
          store: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apple_environment?: string | null
          apple_original_transaction_id: string
          apple_transaction_id?: string | null
          auto_renew?: boolean
          created_at?: string
          device_id: string
          expires_at?: string | null
          google_purchase_token?: string | null
          id?: string
          last_checked_at?: string
          product_id: string
          revoked_at?: string | null
          status?: string
          store?: string
          updated_at?: string
        }
        Update: {
          apple_environment?: string | null
          apple_original_transaction_id?: string
          apple_transaction_id?: string | null
          auto_renew?: boolean
          created_at?: string
          device_id?: string
          expires_at?: string | null
          google_purchase_token?: string | null
          id?: string
          last_checked_at?: string
          product_id?: string
          revoked_at?: string | null
          status?: string
          store?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
