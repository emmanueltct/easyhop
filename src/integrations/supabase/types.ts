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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_activity_logs: {
        Row: {
          action: string
          admin_id: string
          affected_user_id: string | null
          created_at: string
          details: Json | null
          id: string
          reason: string | null
        }
        Insert: {
          action: string
          admin_id: string
          affected_user_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          reason?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          affected_user_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          created_at: string
          id: string
          note: string | null
          product_id: string
          product_name: string
          quantity: number
          unit: string
          unit_price: number
          unit_quantity: number
          variation_id: string
        }
        Insert: {
          cart_id: string
          created_at?: string
          id?: string
          note?: string | null
          product_id: string
          product_name: string
          quantity?: number
          unit: string
          unit_price: number
          unit_quantity?: number
          variation_id: string
        }
        Update: {
          cart_id?: string
          created_at?: string
          id?: string
          note?: string | null
          product_id?: string
          product_name?: string
          quantity?: number
          unit?: string
          unit_price?: number
          unit_quantity?: number
          variation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          id: string
          market_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          market_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          market_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          icon: string
          id: string
          image_url: string | null
          name: string
          name_rw: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          image_url?: string | null
          name: string
          name_rw?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          image_url?: string | null
          name?: string
          name_rw?: string | null
        }
        Relationships: []
      }
      cms_pages: {
        Row: {
          badge_label: string | null
          contact_email: string | null
          contact_phone: string | null
          content: string
          content_rw: string | null
          created_at: string
          hero_image_url: string | null
          id: string
          is_visible: boolean
          slug: string
          subtitle: string | null
          subtitle_rw: string | null
          title: string
          title_rw: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          badge_label?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          content?: string
          content_rw?: string | null
          created_at?: string
          hero_image_url?: string | null
          id?: string
          is_visible?: boolean
          slug: string
          subtitle?: string | null
          subtitle_rw?: string | null
          title?: string
          title_rw?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          badge_label?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          content?: string
          content_rw?: string | null
          created_at?: string
          hero_image_url?: string | null
          id?: string
          is_visible?: boolean
          slug?: string
          subtitle?: string | null
          subtitle_rw?: string | null
          title?: string
          title_rw?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      commission_rule_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          market_id: string | null
          note: string | null
          rule_id: string | null
          seller_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          market_id?: string | null
          note?: string | null
          rule_id?: string | null
          seller_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          market_id?: string | null
          note?: string | null
          rule_id?: string | null
          seller_id?: string | null
        }
        Relationships: []
      }
      commission_rules: {
        Row: {
          commission_mode: string | null
          created_at: string
          id: string
          market_id: string | null
          ranges: Json
          rule_type: string
          seller_id: string | null
          updated_at: string
        }
        Insert: {
          commission_mode?: string | null
          created_at?: string
          id?: string
          market_id?: string | null
          ranges?: Json
          rule_type?: string
          seller_id?: string | null
          updated_at?: string
        }
        Update: {
          commission_mode?: string | null
          created_at?: string
          id?: string
          market_id?: string | null
          ranges?: Json
          rule_type?: string
          seller_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_rules_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          handled: boolean
          handled_at: string | null
          handled_by: string | null
          id: string
          message: string
          name: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          handled?: boolean
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          message: string
          name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          handled?: boolean
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          message?: string
          name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      delivery_addresses: {
        Row: {
          address: string
          created_at: string
          description: string
          id: string
          label: string
          lat: number
          lng: number
          updated_at: string
          user_id: string
        }
        Insert: {
          address: string
          created_at?: string
          description?: string
          id?: string
          label?: string
          lat?: number
          lng?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string
          created_at?: string
          description?: string
          id?: string
          label?: string
          lat?: number
          lng?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      delivery_quotes: {
        Row: {
          created_at: string
          dest_lat: number
          dest_lng: number
          distance_km: number
          duration_minutes: number | null
          id: string
          market_id: string
          origin_lat: number
          origin_lng: number
          user_id: string
        }
        Insert: {
          created_at?: string
          dest_lat: number
          dest_lng: number
          distance_km: number
          duration_minutes?: number | null
          id?: string
          market_id: string
          origin_lat: number
          origin_lng: number
          user_id: string
        }
        Update: {
          created_at?: string
          dest_lat?: number
          dest_lng?: number
          distance_km?: number
          duration_minutes?: number | null
          id?: string
          market_id?: string
          origin_lat?: number
          origin_lng?: number
          user_id?: string
        }
        Relationships: []
      }
      drivers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string
          registered_by: string
          user_id: string | null
          vehicle_plate: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone: string
          registered_by: string
          user_id?: string | null
          vehicle_plate: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string
          registered_by?: string
          user_id?: string | null
          vehicle_plate?: string
        }
        Relationships: []
      }
      dynamic_sections: {
        Row: {
          active: boolean
          content: Json
          created_at: string
          id: string
          image_url: string | null
          section_type: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          content?: Json
          created_at?: string
          id?: string
          image_url?: string | null
          section_type?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          content?: Json
          created_at?: string
          id?: string
          image_url?: string | null
          section_type?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      fcm_tokens: {
        Row: {
          created_at: string
          device_type: string
          id: string
          last_used_at: string
          token: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          device_type?: string
          id?: string
          last_used_at?: string
          token: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          device_type?: string
          id?: string
          last_used_at?: string
          token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      markets: {
        Row: {
          address: string | null
          created_at: string
          description: string
          description_rw: string | null
          id: string
          image_url: string | null
          lat: number
          lng: number
          name: string
          name_rw: string | null
          nearest_street: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          description?: string
          description_rw?: string | null
          id?: string
          image_url?: string | null
          lat?: number
          lng?: number
          name: string
          name_rw?: string | null
          nearest_street?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          description?: string
          description_rw?: string | null
          id?: string
          image_url?: string | null
          lat?: number
          lng?: number
          name?: string
          name_rw?: string | null
          nearest_street?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      notification_audit_logs: {
        Row: {
          action_url: string | null
          body: string
          category: string
          channels: Json
          created_at: string
          dedup_key: string | null
          event_key: string
          id: string
          title: string
          user_id: string
        }
        Insert: {
          action_url?: string | null
          body: string
          category: string
          channels?: Json
          created_at?: string
          dedup_key?: string | null
          event_key: string
          id?: string
          title: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          body?: string
          category?: string
          channels?: Json
          created_at?: string
          dedup_key?: string | null
          event_key?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_category_settings: {
        Row: {
          category: string
          enabled: boolean
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          category: string
          enabled?: boolean
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          category?: string
          enabled?: boolean
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      notification_templates: {
        Row: {
          action_url_template: string | null
          body_template: string
          category: string
          created_at: string
          enabled: boolean
          event_key: string
          id: string
          title_template: string
          updated_at: string
        }
        Insert: {
          action_url_template?: string | null
          body_template: string
          category: string
          created_at?: string
          enabled?: boolean
          event_key: string
          id?: string
          title_template: string
          updated_at?: string
        }
        Update: {
          action_url_template?: string | null
          body_template?: string
          category?: string
          created_at?: string
          enabled?: boolean
          event_key?: string
          id?: string
          title_template?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_url: string | null
          category: string | null
          created_at: string
          id: string
          message: string
          read: boolean
          title: string
          user_id: string
        }
        Insert: {
          action_url?: string | null
          category?: string | null
          created_at?: string
          id?: string
          message: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          category?: string | null
          created_at?: string
          id?: string
          message?: string
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      order_activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: string
          metadata: Json
          new_status: string | null
          note: string | null
          old_status: string | null
          order_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          new_status?: string | null
          note?: string | null
          old_status?: string | null
          order_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          new_status?: string | null
          note?: string | null
          old_status?: string | null
          order_id?: string
        }
        Relationships: []
      }
      order_fee_types: {
        Row: {
          active: boolean
          amount: number
          applies_to: string
          code: string
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          amount?: number
          applies_to?: string
          code: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount?: number
          applies_to?: string
          code?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      order_item_statuses: {
        Row: {
          created_at: string
          id: string
          note: string | null
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          refund_amount: number
          seller_id: string | null
          status: string
          unit: string
          unit_price: number
          updated_at: string
          variation_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
          product_id?: string | null
          product_name: string
          quantity?: number
          refund_amount?: number
          seller_id?: string | null
          status?: string
          unit?: string
          unit_price?: number
          updated_at?: string
          variation_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          refund_amount?: number
          seller_id?: string | null
          status?: string
          unit?: string
          unit_price?: number
          updated_at?: string
          variation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_item_statuses_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_label: string | null
          additional_delivery_instructions: string
          agent_commission: number
          archived_at: string | null
          archived_by: string | null
          archived_reason: string | null
          assigned_agent_id: string | null
          cart_snapshot: Json
          cell: string | null
          commission_snapshot: Json
          created_at: string
          delivery_address: string | null
          delivery_description: string | null
          delivery_fee_agreed_amount: number | null
          delivery_fee_agreed_at: string | null
          delivery_fee_agreed_by: string | null
          delivery_fee_status: string
          delivery_distance_km: number | null
          delivery_lat: number | null
          delivery_lng: number | null
          delivery_quote_id: string | null
          delivery_pricing_breakdown: Json
          distance_cost: number
          district: string | null
          driver_id: string | null
          estimated_delivery_minutes: number | null
          extra_fees: Json
          extra_fees_total: number
          formatted_address: string | null
          fulfillment_type: string
          google_maps_location_url: string | null
          id: string
          location_source: string | null
          market_id: string
          market_lat: number | null
          market_lng: number | null
          packing_fee: number
          payment_amount: number | null
          payment_tx_id: string | null
          pickup_note: string | null
          platform_fee: number
          quantity_fee: number
          recipient_name: string | null
          recipient_phone: string | null
          refund_amount: number
          sector: string | null
          status: string
          street_address: string | null
          subtotal: number | null
          support_brief: string | null
          support_brief_at: string | null
          support_brief_by: string | null
          total: number
          transport_fee: number
          transport_mode_id: string | null
          transport_plan_acknowledged: boolean
          transport_plan_acknowledged_at: string | null
          updated_at: string
          user_id: string
          village: string | null
        }
        Insert: {
          address_label?: string | null
          additional_delivery_instructions?: string
          agent_commission?: number
          archived_at?: string | null
          archived_by?: string | null
          archived_reason?: string | null
          assigned_agent_id?: string | null
          cart_snapshot?: Json
          cell?: string | null
          commission_snapshot?: Json
          created_at?: string
          delivery_address?: string | null
          delivery_description?: string | null
          delivery_fee_agreed_amount?: number | null
          delivery_fee_agreed_at?: string | null
          delivery_fee_agreed_by?: string | null
          delivery_fee_status?: string
          delivery_distance_km?: number | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_quote_id?: string | null
          delivery_pricing_breakdown?: Json
          distance_cost?: number
          district?: string | null
          driver_id?: string | null
          estimated_delivery_minutes?: number | null
          extra_fees?: Json
          extra_fees_total?: number
          formatted_address?: string | null
          fulfillment_type?: string
          google_maps_location_url?: string | null
          id?: string
          location_source?: string | null
          market_id: string
          market_lat?: number | null
          market_lng?: number | null
          packing_fee?: number
          payment_amount?: number | null
          payment_tx_id?: string | null
          pickup_note?: string | null
          platform_fee?: number
          quantity_fee?: number
          recipient_name?: string | null
          recipient_phone?: string | null
          refund_amount?: number
          sector?: string | null
          status?: string
          street_address?: string | null
          subtotal?: number | null
          support_brief?: string | null
          support_brief_at?: string | null
          support_brief_by?: string | null
          total?: number
          transport_fee?: number
          transport_mode_id?: string | null
          transport_plan_acknowledged?: boolean
          transport_plan_acknowledged_at?: string | null
          updated_at?: string
          user_id: string
          village?: string | null
        }
        Update: {
          address_label?: string | null
          additional_delivery_instructions?: string
          agent_commission?: number
          archived_at?: string | null
          archived_by?: string | null
          archived_reason?: string | null
          assigned_agent_id?: string | null
          cart_snapshot?: Json
          cell?: string | null
          commission_snapshot?: Json
          created_at?: string
          delivery_address?: string | null
          delivery_description?: string | null
          delivery_fee_agreed_amount?: number | null
          delivery_fee_agreed_at?: string | null
          delivery_fee_agreed_by?: string | null
          delivery_fee_status?: string
          delivery_distance_km?: number | null
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_quote_id?: string | null
          delivery_pricing_breakdown?: Json
          distance_cost?: number
          district?: string | null
          driver_id?: string | null
          estimated_delivery_minutes?: number | null
          extra_fees?: Json
          extra_fees_total?: number
          formatted_address?: string | null
          fulfillment_type?: string
          google_maps_location_url?: string | null
          id?: string
          location_source?: string | null
          market_id?: string
          market_lat?: number | null
          market_lng?: number | null
          packing_fee?: number
          payment_amount?: number | null
          payment_tx_id?: string | null
          pickup_note?: string | null
          platform_fee?: number
          quantity_fee?: number
          recipient_name?: string | null
          recipient_phone?: string | null
          refund_amount?: number
          sector?: string | null
          status?: string
          street_address?: string | null
          subtotal?: number | null
          support_brief?: string | null
          support_brief_at?: string | null
          support_brief_by?: string | null
          total?: number
          transport_fee?: number
          transport_mode_id?: string | null
          transport_plan_acknowledged?: boolean
          transport_plan_acknowledged_at?: string | null
          updated_at?: string
          user_id?: string
          village?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_transport_mode_id_fkey"
            columns: ["transport_mode_id"]
            isOneToOne: false
            referencedRelation: "transport_modes"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_settings: {
        Row: {
          allow_seller_direct: boolean
          id: number
          instructions: string
          payout_mode: string
          system_momo_name: string
          system_momo_number: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allow_seller_direct?: boolean
          id?: number
          instructions?: string
          payout_mode?: string
          system_momo_name?: string
          system_momo_number?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_seller_direct?: boolean
          id?: number
          instructions?: string
          payout_mode?: string
          system_momo_name?: string
          system_momo_number?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_fees: {
        Row: {
          agent_commission_percent: number
          client_fee_percent: number
          commission_buyer_share: number
          commission_mode: string
          commission_seller_share: number
          created_at: string
          delivery_base_km: number
          delivery_base_price: number
          delivery_extra_per_km: number
          delivery_mode: string
          free_delivery_threshold: number
          id: string
          min_order_amount: number
          seller_fee_percent: number
          transport_fee_per_km: number
          updated_at: string
        }
        Insert: {
          agent_commission_percent?: number
          client_fee_percent?: number
          commission_buyer_share?: number
          commission_mode?: string
          commission_seller_share?: number
          created_at?: string
          delivery_base_km?: number
          delivery_base_price?: number
          delivery_extra_per_km?: number
          delivery_mode?: string
          free_delivery_threshold?: number
          id?: string
          min_order_amount?: number
          seller_fee_percent?: number
          transport_fee_per_km?: number
          updated_at?: string
        }
        Update: {
          agent_commission_percent?: number
          client_fee_percent?: number
          commission_buyer_share?: number
          commission_mode?: string
          commission_seller_share?: number
          created_at?: string
          delivery_base_km?: number
          delivery_base_price?: number
          delivery_extra_per_km?: number
          delivery_mode?: string
          free_delivery_threshold?: number
          id?: string
          min_order_amount?: number
          seller_fee_percent?: number
          transport_fee_per_km?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_wallet_owner: {
        Row: {
          id: number
          owner_user_id: string
          updated_at: string
        }
        Insert: {
          id?: number
          owner_user_id: string
          updated_at?: string
        }
        Update: {
          id?: number
          owner_user_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_discounts: {
        Row: {
          active: boolean
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          listing_id: string
          starts_at: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          listing_id: string
          starts_at?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          listing_id?: string
          starts_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_discounts_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "product_market_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      product_market_listings: {
        Row: {
          closed: boolean
          closed_note: string | null
          created_at: string
          id: string
          market_id: string
          product_id: string
          seller_id: string
          seller_image_public_id: string | null
          seller_image_url: string | null
          status: string
          updated_at: string
        }
        Insert: {
          closed?: boolean
          closed_note?: string | null
          created_at?: string
          id?: string
          market_id: string
          product_id: string
          seller_id: string
          seller_image_public_id?: string | null
          seller_image_url?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          closed?: boolean
          closed_note?: string | null
          created_at?: string
          id?: string
          market_id?: string
          product_id?: string
          seller_id?: string
          seller_image_public_id?: string | null
          seller_image_url?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_market_listings_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_market_listings_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_market_listings_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      product_promotions: {
        Row: {
          auto_generated: boolean
          created_at: string
          hidden: boolean
          id: string
          product_id: string
          reason: string
          score: number
          updated_at: string
        }
        Insert: {
          auto_generated?: boolean
          created_at?: string
          hidden?: boolean
          id?: string
          product_id: string
          reason: string
          score?: number
          updated_at?: string
        }
        Update: {
          auto_generated?: boolean
          created_at?: string
          hidden?: boolean
          id?: string
          product_id?: string
          reason?: string
          score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_promotions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_recommendations: {
        Row: {
          created_at: string
          id: string
          note: string | null
          product_id: string
          recommended_product_id: string
          seller_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          product_id: string
          recommended_product_id: string
          seller_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          product_id?: string
          recommended_product_id?: string
          seller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_recommendations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_recommendations_recommended_product_id_fkey"
            columns: ["recommended_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          comment: string
          created_at: string
          id: string
          product_id: string
          rating: number
          user_id: string
        }
        Insert: {
          comment?: string
          created_at?: string
          id?: string
          product_id: string
          rating?: number
          user_id: string
        }
        Update: {
          comment?: string
          created_at?: string
          id?: string
          product_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: []
      }
      product_variations: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          option_description: string | null
          option_image: string | null
          option_image_public_id: string | null
          option_title: string | null
          price: number
          quantity: number
          unit: string
        }
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          option_description?: string | null
          option_image?: string | null
          option_image_public_id?: string | null
          option_title?: string | null
          price: number
          quantity?: number
          unit: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          option_description?: string | null
          option_image?: string | null
          option_image_public_id?: string | null
          option_title?: string | null
          price?: number
          quantity?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "product_market_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          allow_amount_request: boolean
          category_id: string | null
          created_at: string
          created_by: string
          description: string
          description_rw: string | null
          id: string
          image_url: string | null
          max_request_amount: number | null
          min_request_amount: number | null
          name: string
          name_rw: string | null
          updated_at: string
        }
        Insert: {
          allow_amount_request?: boolean
          category_id?: string | null
          created_at?: string
          created_by: string
          description?: string
          description_rw?: string | null
          id?: string
          image_url?: string | null
          max_request_amount?: number | null
          min_request_amount?: number | null
          name: string
          name_rw?: string | null
          updated_at?: string
        }
        Update: {
          allow_amount_request?: boolean
          category_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          description_rw?: string | null
          id?: string
          image_url?: string | null
          max_request_amount?: number | null
          min_request_amount?: number | null
          name?: string
          name_rw?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_provider: string
          avatar_url: string | null
          blacklist_reason: string | null
          created_at: string
          district: string | null
          email: string | null
          full_name: string | null
          id: string
          location_description: string | null
          phone: string | null
          profile_completed: boolean | null
          sector: string | null
          status: string
          street_address: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          auth_provider?: string
          avatar_url?: string | null
          blacklist_reason?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          location_description?: string | null
          phone?: string | null
          profile_completed?: boolean | null
          sector?: string | null
          status?: string
          street_address?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          auth_provider?: string
          avatar_url?: string | null
          blacklist_reason?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          location_description?: string | null
          phone?: string | null
          profile_completed?: boolean | null
          sector?: string | null
          status?: string
          street_address?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      refund_items: {
        Row: {
          id: string
          order_item_status_id: string | null
          product_id: string | null
          product_name: string
          quantity: number
          reason: string | null
          refund_amount: number
          refund_id: string
          seller_id: string | null
          unit_price: number
        }
        Insert: {
          id?: string
          order_item_status_id?: string | null
          product_id?: string | null
          product_name?: string
          quantity?: number
          reason?: string | null
          refund_amount?: number
          refund_id: string
          seller_id?: string | null
          unit_price?: number
        }
        Update: {
          id?: string
          order_item_status_id?: string | null
          product_id?: string | null
          product_name?: string
          quantity?: number
          reason?: string | null
          refund_amount?: number
          refund_id?: string
          seller_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "refund_items_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      refund_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          new_status: string | null
          note: string | null
          old_status: string | null
          performed_by: string
          refund_id: string
        }
        Insert: {
          action?: string
          created_at?: string
          id?: string
          new_status?: string | null
          note?: string | null
          old_status?: string | null
          performed_by: string
          refund_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          new_status?: string | null
          note?: string | null
          old_status?: string | null
          performed_by?: string
          refund_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_logs_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      refund_reports: {
        Row: {
          buyer_id: string
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          id: string
          order_id: string
          order_item_status_id: string | null
          product_name: string
          refund_amount: number
          seller_id: string | null
          status: string
        }
        Insert: {
          buyer_id: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          id?: string
          order_id: string
          order_item_status_id?: string | null
          product_name?: string
          refund_amount?: number
          seller_id?: string | null
          status?: string
        }
        Update: {
          buyer_id?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          id?: string
          order_id?: string
          order_item_status_id?: string | null
          product_name?: string
          refund_amount?: number
          seller_id?: string | null
          status?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          buyer_id: string
          created_at: string
          created_by: string
          id: string
          order_id: string
          processed_at: string | null
          processed_by: string | null
          status: string
          total_refund_amount: number
        }
        Insert: {
          buyer_id: string
          created_at?: string
          created_by: string
          id?: string
          order_id: string
          processed_at?: string | null
          processed_by?: string | null
          status?: string
          total_refund_amount?: number
        }
        Update: {
          buyer_id?: string
          created_at?: string
          created_by?: string
          id?: string
          order_id?: string
          processed_at?: string | null
          processed_by?: string | null
          status?: string
          total_refund_amount?: number
        }
        Relationships: []
      }
      seller_payment_accounts: {
        Row: {
          approved: boolean
          created_at: string
          direct_payment_enabled: boolean
          id: string
          momo_name: string
          momo_number: string
          seller_id: string
          updated_at: string
        }
        Insert: {
          approved?: boolean
          created_at?: string
          direct_payment_enabled?: boolean
          id?: string
          momo_name?: string
          momo_number?: string
          seller_id: string
          updated_at?: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          direct_payment_enabled?: boolean
          id?: string
          momo_name?: string
          momo_number?: string
          seller_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_settings: {
        Row: {
          closed_message: string
          closing_time: string
          delivery_time_message: string
          emergency_closed: boolean
          emergency_message: string
          id: number
          is_open_24h: boolean
          opening_time: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          closed_message?: string
          closing_time?: string
          delivery_time_message?: string
          emergency_closed?: boolean
          emergency_message?: string
          id?: number
          is_open_24h?: boolean
          opening_time?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          closed_message?: string
          closing_time?: string
          delivery_time_message?: string
          emergency_closed?: boolean
          emergency_message?: string
          id?: number
          is_open_24h?: boolean
          opening_time?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          from_admin: boolean
          id: string
          read_at: string | null
          sender_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          from_admin?: boolean
          id?: string
          read_at?: string | null
          sender_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          from_admin?: boolean
          id?: string
          read_at?: string | null
          sender_id?: string
          user_id?: string
        }
        Relationships: []
      }
      transport_quantity_rules: {
        Row: {
          created_at: string
          extra_cost: number
          id: string
          max_qty: number
          min_qty: number
          unit_type: string
        }
        Insert: {
          created_at?: string
          extra_cost?: number
          id?: string
          max_qty?: number
          min_qty?: number
          unit_type?: string
        }
        Update: {
          created_at?: string
          extra_cost?: number
          id?: string
          max_qty?: number
          min_qty?: number
          unit_type?: string
        }
        Relationships: []
      }
      transport_modes: {
        Row: { active: boolean; created_at: string; description: string; id: string; image_url: string | null; legacy_default: boolean; name: string; updated_at: string }
        Insert: { active?: boolean; created_at?: string; description?: string; id?: string; image_url?: string | null; legacy_default?: boolean; name: string; updated_at?: string }
        Update: { active?: boolean; created_at?: string; description?: string; id?: string; image_url?: string | null; legacy_default?: boolean; name?: string; updated_at?: string }
        Relationships: []
      }
      transport_mode_pricing: {
        Row: {
          active: boolean; base_distance_km: number; base_fee: number; created_at: string; delivery_mode: string;
          distance_fee_per_km: number; free_delivery_threshold: number; id: string; market_id: string | null;
          max_volume_liters: number | null; max_weight_kg: number | null; mode_id: string; updated_at: string;
          volume_fee_per_liter: number; weight_fee_per_kg: number; minimum_delivery_fee: number; maximum_delivery_fee: number | null;
          handling_fee: number; per_trip_fee: number; allow_multiple_trips: boolean; quantity_pricing_strategy: string; primary_quantity_unit: string
        }
        Insert: {
          active?: boolean; base_distance_km?: number; base_fee?: number; created_at?: string; delivery_mode?: string;
          distance_fee_per_km?: number; free_delivery_threshold?: number; id?: string; market_id?: string | null;
          max_volume_liters?: number | null; max_weight_kg?: number | null; mode_id: string; updated_at?: string;
          volume_fee_per_liter?: number; weight_fee_per_kg?: number; minimum_delivery_fee?: number; maximum_delivery_fee?: number | null;
          handling_fee?: number; per_trip_fee?: number; allow_multiple_trips?: boolean; quantity_pricing_strategy?: string; primary_quantity_unit?: string
        }
        Update: {
          active?: boolean; base_distance_km?: number; base_fee?: number; created_at?: string; delivery_mode?: string;
          distance_fee_per_km?: number; free_delivery_threshold?: number; id?: string; market_id?: string | null;
          max_volume_liters?: number | null; max_weight_kg?: number | null; mode_id?: string; updated_at?: string;
          volume_fee_per_liter?: number; weight_fee_per_kg?: number; minimum_delivery_fee?: number; maximum_delivery_fee?: number | null;
          handling_fee?: number; per_trip_fee?: number; allow_multiple_trips?: boolean; quantity_pricing_strategy?: string; primary_quantity_unit?: string
        }
        Relationships: [
          { foreignKeyName: "transport_mode_pricing_market_id_fkey"; columns: ["market_id"]; isOneToOne: false; referencedRelation: "markets"; referencedColumns: ["id"] },
          { foreignKeyName: "transport_mode_pricing_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      transport_mode_unit_capacities: {
        Row: { id: string; mode_id: string; market_id: string | null; unit: string; max_quantity: number; created_at: string; updated_at: string }
        Insert: { id?: string; mode_id: string; market_id?: string | null; unit: string; max_quantity: number; created_at?: string; updated_at?: string }
        Update: { id?: string; mode_id?: string; market_id?: string | null; unit?: string; max_quantity?: number; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "transport_mode_unit_capacities_market_id_fkey"; columns: ["market_id"]; isOneToOne: false; referencedRelation: "markets"; referencedColumns: ["id"] },
          { foreignKeyName: "transport_mode_unit_capacities_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      product_shipping_profiles: {
        Row: { variation_id: string; weight_kg_per_unit: number | null; volume_liters_per_unit: number | null; handling_fee: number; handling_category: string | null; updated_at: string }
        Insert: { variation_id: string; weight_kg_per_unit?: number | null; volume_liters_per_unit?: number | null; handling_fee?: number; handling_category?: string | null; updated_at?: string }
        Update: { variation_id?: string; weight_kg_per_unit?: number | null; volume_liters_per_unit?: number | null; handling_fee?: number; handling_category?: string | null; updated_at?: string }
        Relationships: [{ foreignKeyName: "product_shipping_profiles_variation_id_fkey"; columns: ["variation_id"]; isOneToOne: true; referencedRelation: "product_variations"; referencedColumns: ["id"] }]
      }
      product_transport_rules: {
        Row: { variation_id: string; can_share_main: boolean; separate_quantity_threshold: number | null; separate_weight_threshold_kg: number | null; secondary_mode_id: string | null; requires_own_vehicle: boolean; can_share_secondary: boolean; compatibility_group: string | null; updated_at: string }
        Insert: { variation_id: string; can_share_main?: boolean; separate_quantity_threshold?: number | null; separate_weight_threshold_kg?: number | null; secondary_mode_id?: string | null; requires_own_vehicle?: boolean; can_share_secondary?: boolean; compatibility_group?: string | null; updated_at?: string }
        Update: { variation_id?: string; can_share_main?: boolean; separate_quantity_threshold?: number | null; separate_weight_threshold_kg?: number | null; secondary_mode_id?: string | null; requires_own_vehicle?: boolean; can_share_secondary?: boolean; compatibility_group?: string | null; updated_at?: string }
        Relationships: [
          { foreignKeyName: "product_transport_rules_variation_id_fkey"; columns: ["variation_id"]; isOneToOne: true; referencedRelation: "product_variations"; referencedColumns: ["id"] },
          { foreignKeyName: "product_transport_rules_secondary_mode_id_fkey"; columns: ["secondary_mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      product_transport_rule_eligible_modes: {
        Row: { variation_id: string; mode_id: string; created_at: string }
        Insert: { variation_id: string; mode_id: string; created_at?: string }
        Update: { variation_id?: string; mode_id?: string; created_at?: string }
        Relationships: [
          { foreignKeyName: "product_transport_rule_eligible_modes_variation_id_fkey"; columns: ["variation_id"]; isOneToOne: false; referencedRelation: "product_transport_rules"; referencedColumns: ["variation_id"] },
          { foreignKeyName: "product_transport_rule_eligible_modes_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      product_transport_quantity_rules: {
        Row: { id: string; variation_id: string; product_id: string; market_id: string | null; scope: "variation" | "market_product" | "global_product"; unit: string; min_quantity: number; max_quantity: number | null; can_share_main: boolean; requires_dedicated_transport: boolean; compatibility_group: string | null; active: boolean; admin_description: string; created_at: string; updated_at: string }
        Insert: { id?: string; variation_id: string; product_id: string; market_id?: string | null; scope?: "variation" | "market_product" | "global_product"; unit: string; min_quantity: number; max_quantity?: number | null; can_share_main?: boolean; requires_dedicated_transport?: boolean; compatibility_group?: string | null; active?: boolean; admin_description?: string; created_at?: string; updated_at?: string }
        Update: { id?: string; variation_id?: string; product_id?: string; market_id?: string | null; scope?: "variation" | "market_product" | "global_product"; unit?: string; min_quantity?: number; max_quantity?: number | null; can_share_main?: boolean; requires_dedicated_transport?: boolean; compatibility_group?: string | null; active?: boolean; admin_description?: string; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "product_transport_quantity_rules_variation_id_fkey"; columns: ["variation_id"]; isOneToOne: false; referencedRelation: "product_variations"; referencedColumns: ["id"] },
          { foreignKeyName: "product_transport_quantity_rules_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "product_transport_quantity_rules_market_id_fkey"; columns: ["market_id"]; isOneToOne: false; referencedRelation: "markets"; referencedColumns: ["id"] }
        ]
      }
      product_transport_quantity_rule_modes: {
        Row: { rule_id: string; mode_id: string }
        Insert: { rule_id: string; mode_id: string }
        Update: { rule_id?: string; mode_id?: string }
        Relationships: [
          { foreignKeyName: "product_transport_quantity_rule_modes_rule_id_fkey"; columns: ["rule_id"]; isOneToOne: false; referencedRelation: "product_transport_quantity_rules"; referencedColumns: ["id"] },
          { foreignKeyName: "product_transport_quantity_rule_modes_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      transport_additional_fees: {
        Row: { id: string; code: string; name: string; mode_id: string | null; market_id: string | null; amount: number; minimum_distance_km: number; maximum_distance_km: number | null; active: boolean; created_at: string; updated_at: string }
        Insert: { id?: string; code: string; name: string; mode_id?: string | null; market_id?: string | null; amount: number; minimum_distance_km?: number; maximum_distance_km?: number | null; active?: boolean; created_at?: string; updated_at?: string }
        Update: { id?: string; code?: string; name?: string; mode_id?: string | null; market_id?: string | null; amount?: number; minimum_distance_km?: number; maximum_distance_km?: number | null; active?: boolean; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "transport_additional_fees_market_id_fkey"; columns: ["market_id"]; isOneToOne: false; referencedRelation: "markets"; referencedColumns: ["id"] },
          { foreignKeyName: "transport_additional_fees_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      transport_quantity_range_rules: {
        Row: { id: string; market_id: string | null; mode_id: string; unit: string; display_unit: string; min_quantity: number; max_quantity: number | null; fixed_fee: number; active: boolean; created_at: string; updated_at: string }
        Insert: { id?: string; market_id?: string | null; mode_id: string; unit: string; display_unit: string; min_quantity: number; max_quantity?: number | null; fixed_fee: number; active?: boolean; created_at?: string; updated_at?: string }
        Update: { id?: string; market_id?: string | null; mode_id?: string; unit?: string; display_unit?: string; min_quantity?: number; max_quantity?: number | null; fixed_fee?: number; active?: boolean; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "transport_quantity_range_rules_market_id_fkey"; columns: ["market_id"]; isOneToOne: false; referencedRelation: "markets"; referencedColumns: ["id"] },
          { foreignKeyName: "transport_quantity_range_rules_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      transport_distance_range_rules: {
        Row: { id: string; market_id: string | null; mode_id: string; min_distance_km: number; max_distance_km: number | null; fee_per_km: number; active: boolean; created_at: string; updated_at: string }
        Insert: { id?: string; market_id?: string | null; mode_id: string; min_distance_km: number; max_distance_km?: number | null; fee_per_km: number; active?: boolean; created_at?: string; updated_at?: string }
        Update: { id?: string; market_id?: string | null; mode_id?: string; min_distance_km?: number; max_distance_km?: number | null; fee_per_km?: number; active?: boolean; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "transport_distance_range_rules_market_id_fkey"; columns: ["market_id"]; isOneToOne: false; referencedRelation: "markets"; referencedColumns: ["id"] },
          { foreignKeyName: "transport_distance_range_rules_mode_id_fkey"; columns: ["mode_id"]; isOneToOne: false; referencedRelation: "transport_modes"; referencedColumns: ["id"] }
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      village_business_areas: {
        Row: {
          created_at: string
          id: string
          name: string
          sector_id: string
          transport_cost: number
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          sector_id: string
          transport_cost?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sector_id?: string
          transport_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "village_business_areas_sector_id_fkey"
            columns: ["sector_id"]
            isOneToOne: false
            referencedRelation: "village_sectors"
            referencedColumns: ["id"]
          },
        ]
      }
      village_districts: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      village_order_items: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          refund_amount: number
          total: number
          unavailable: boolean
          unit: string
          unit_price: number
          vendor_product_id: string | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          quantity?: number
          refund_amount?: number
          total: number
          unavailable?: boolean
          unit: string
          unit_price: number
          vendor_product_id?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          refund_amount?: number
          total?: number
          unavailable?: boolean
          unit?: string
          unit_price?: number
          vendor_product_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "village_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "village_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "village_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_order_items_vendor_product_id_fkey"
            columns: ["vendor_product_id"]
            isOneToOne: false
            referencedRelation: "village_vendor_products"
            referencedColumns: ["id"]
          },
        ]
      }
      village_orders: {
        Row: {
          business_area_id: string
          buyer_name: string
          buyer_phone: string
          buyer_user_id: string | null
          commission: number
          commission_payer: string
          created_at: string
          delivery_description: string | null
          delivery_distance_km: number | null
          delivery_location: string | null
          district_id: string
          id: string
          notes: string | null
          payer_name: string | null
          payer_phone: string | null
          payer_same: boolean
          pricing_snapshot: Json
          receiver_name: string | null
          receiver_phone: string | null
          receiver_same: boolean
          refund_amount: number
          sector_id: string
          status: string
          subtotal: number
          total_paid: number
          tracking_code: string | null
          transport: number
          updated_at: string
          vendor_id: string
        }
        Insert: {
          business_area_id: string
          buyer_name: string
          buyer_phone: string
          buyer_user_id?: string | null
          commission?: number
          commission_payer?: string
          created_at?: string
          delivery_description?: string | null
          delivery_distance_km?: number | null
          delivery_location?: string | null
          district_id: string
          id?: string
          notes?: string | null
          payer_name?: string | null
          payer_phone?: string | null
          payer_same?: boolean
          pricing_snapshot?: Json
          receiver_name?: string | null
          receiver_phone?: string | null
          receiver_same?: boolean
          refund_amount?: number
          sector_id: string
          status?: string
          subtotal?: number
          total_paid?: number
          tracking_code?: string | null
          transport?: number
          updated_at?: string
          vendor_id: string
        }
        Update: {
          business_area_id?: string
          buyer_name?: string
          buyer_phone?: string
          buyer_user_id?: string | null
          commission?: number
          commission_payer?: string
          created_at?: string
          delivery_description?: string | null
          delivery_distance_km?: number | null
          delivery_location?: string | null
          district_id?: string
          id?: string
          notes?: string | null
          payer_name?: string | null
          payer_phone?: string | null
          payer_same?: boolean
          pricing_snapshot?: Json
          receiver_name?: string | null
          receiver_phone?: string | null
          receiver_same?: boolean
          refund_amount?: number
          sector_id?: string
          status?: string
          subtotal?: number
          total_paid?: number
          tracking_code?: string | null
          transport?: number
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "village_orders_business_area_id_fkey"
            columns: ["business_area_id"]
            isOneToOne: false
            referencedRelation: "village_business_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_orders_district_id_fkey"
            columns: ["district_id"]
            isOneToOne: false
            referencedRelation: "village_districts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_orders_sector_id_fkey"
            columns: ["sector_id"]
            isOneToOne: false
            referencedRelation: "village_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "village_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      village_product_proposals: {
        Row: {
          allow_amount_based: boolean
          created_at: string
          created_product_id: string | null
          default_unit: string
          id: string
          image_url: string | null
          name: string
          notes: string | null
          proposed_by: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          vendor_id: string
        }
        Insert: {
          allow_amount_based?: boolean
          created_at?: string
          created_product_id?: string | null
          default_unit?: string
          id?: string
          image_url?: string | null
          name: string
          notes?: string | null
          proposed_by?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          vendor_id: string
        }
        Update: {
          allow_amount_based?: boolean
          created_at?: string
          created_product_id?: string | null
          default_unit?: string
          id?: string
          image_url?: string | null
          name?: string
          notes?: string | null
          proposed_by?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "village_product_proposals_created_product_id_fkey"
            columns: ["created_product_id"]
            isOneToOne: false
            referencedRelation: "village_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_product_proposals_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "village_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      village_product_units: {
        Row: {
          created_at: string
          id: string
          product_id: string
          unit_code: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          unit_code: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          unit_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "village_product_units_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "village_products"
            referencedColumns: ["id"]
          },
        ]
      }
      village_products: {
        Row: {
          allow_amount_based: boolean
          created_at: string
          default_unit: string
          id: string
          image_url: string | null
          name: string
          name_rw: string | null
        }
        Insert: {
          allow_amount_based?: boolean
          created_at?: string
          default_unit?: string
          id?: string
          image_url?: string | null
          name: string
          name_rw?: string | null
        }
        Update: {
          allow_amount_based?: boolean
          created_at?: string
          default_unit?: string
          id?: string
          image_url?: string | null
          name?: string
          name_rw?: string | null
        }
        Relationships: []
      }
      village_sectors: {
        Row: {
          created_at: string
          district_id: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          district_id: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          district_id?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "village_sectors_district_id_fkey"
            columns: ["district_id"]
            isOneToOne: false
            referencedRelation: "village_districts"
            referencedColumns: ["id"]
          },
        ]
      }
      village_settings: {
        Row: {
          feature_enabled: boolean
          id: number
          updated_at: string
          whatsapp_template: string
        }
        Insert: {
          feature_enabled?: boolean
          id?: number
          updated_at?: string
          whatsapp_template?: string
        }
        Update: {
          feature_enabled?: boolean
          id?: number
          updated_at?: string
          whatsapp_template?: string
        }
        Relationships: []
      }
      village_tracking_links: {
        Row: {
          buyer_phone: string
          created_at: string
          id: string
          ip: string | null
          last_opened_at: string | null
          open_count: number
          token: string
          user_agent: string | null
        }
        Insert: {
          buyer_phone: string
          created_at?: string
          id?: string
          ip?: string | null
          last_opened_at?: string | null
          open_count?: number
          token: string
          user_agent?: string | null
        }
        Update: {
          buyer_phone?: string
          created_at?: string
          id?: string
          ip?: string | null
          last_opened_at?: string | null
          open_count?: number
          token?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      village_units: {
        Row: {
          code: string
          created_at: string
          id: string
          label: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          label: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          label?: string
        }
        Relationships: []
      }
      village_vendor_products: {
        Row: {
          available: boolean
          created_at: string
          discount_amount: number
          id: string
          price: number
          pricing_mode: string
          product_id: string
          unit: string
          vendor_id: string
        }
        Insert: {
          available?: boolean
          created_at?: string
          discount_amount?: number
          id?: string
          price: number
          pricing_mode?: string
          product_id: string
          unit: string
          vendor_id: string
        }
        Update: {
          available?: boolean
          created_at?: string
          discount_amount?: number
          id?: string
          price?: number
          pricing_mode?: string
          product_id?: string
          unit?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "village_vendor_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "village_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "village_vendor_products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "village_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      village_vendors: {
        Row: {
          auth_created_at: string | null
          blocked: boolean
          business_area_id: string
          business_name: string | null
          commission_buyer_share: number
          commission_fixed_amount: number
          commission_mode: string
          commission_payer: string
          commission_percent: number
          commission_rules: Json
          commission_vendor_share: number
          created_at: string
          email: string | null
          id: string
          must_change_password: boolean
          name: string
          phone: string
          transport_fixed_amount: number
          transport_free_above: number | null
          transport_mode: string
          transport_rules: Json
          updated_at: string
          user_id: string | null
        }
        Insert: {
          auth_created_at?: string | null
          blocked?: boolean
          business_area_id: string
          business_name?: string | null
          commission_buyer_share?: number
          commission_fixed_amount?: number
          commission_mode?: string
          commission_payer?: string
          commission_percent?: number
          commission_rules?: Json
          commission_vendor_share?: number
          created_at?: string
          email?: string | null
          id?: string
          must_change_password?: boolean
          name: string
          phone: string
          transport_fixed_amount?: number
          transport_free_above?: number | null
          transport_mode?: string
          transport_rules?: Json
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          auth_created_at?: string | null
          blocked?: boolean
          business_area_id?: string
          business_name?: string | null
          commission_buyer_share?: number
          commission_fixed_amount?: number
          commission_mode?: string
          commission_payer?: string
          commission_percent?: number
          commission_rules?: Json
          commission_vendor_share?: number
          created_at?: string
          email?: string | null
          id?: string
          must_change_password?: boolean
          name?: string
          phone?: string
          transport_fixed_amount?: number
          transport_free_above?: number | null
          transport_mode?: string
          transport_rules?: Json
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "village_vendors_business_area_id_fkey"
            columns: ["business_area_id"]
            isOneToOne: false
            referencedRelation: "village_business_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_ledger: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          created_by: string | null
          description: string
          entry_type: string
          id: string
          locked: boolean
          reference_id: string | null
          reference_type: string | null
          user_id: string
        }
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          created_by?: string | null
          description?: string
          entry_type: string
          id?: string
          locked?: boolean
          reference_id?: string | null
          reference_type?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          created_by?: string | null
          description?: string
          entry_type?: string
          id?: string
          locked?: boolean
          reference_id?: string | null
          reference_type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wishlists: {
        Row: {
          created_at: string
          id: string
          product_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_audit_logs: {
        Row: {
          action: string
          created_at: string
          details: Json
          id: string
          new_status: string | null
          old_status: string | null
          performed_by: string
          withdrawal_id: string
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json
          id?: string
          new_status?: string | null
          old_status?: string | null
          performed_by: string
          withdrawal_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json
          id?: string
          new_status?: string | null
          old_status?: string | null
          performed_by?: string
          withdrawal_id?: string
        }
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          amount: number
          created_at: string
          id: string
          initiated_by: string | null
          initiator_role: string
          notes: string
          paid_at: string | null
          paid_by: string | null
          payment_amount: number | null
          payment_destination: string
          payment_method: string
          payment_tx_id: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          initiated_by?: string | null
          initiator_role?: string
          notes?: string
          paid_at?: string | null
          paid_by?: string | null
          payment_amount?: number | null
          payment_destination?: string
          payment_method?: string
          payment_tx_id?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          initiated_by?: string | null
          initiator_role?: string
          notes?: string
          paid_at?: string | null
          paid_by?: string | null
          payment_amount?: number | null
          payment_destination?: string
          payment_method?: string
          payment_tx_id?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      product_reviews_public: {
        Row: {
          comment: string | null
          created_at: string | null
          id: string | null
          is_mine: boolean | null
          product_id: string | null
          rating: number | null
          reviewer_name: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_delete_order: {
        Args: { p_order_id: string; p_reason?: string | null }
        Returns: boolean
      }
      save_transport_mode_unit_capacities: {
        Args: { p_mode_id: string; p_market_id: string | null; p_capacities: Json }
        Returns: undefined
      }
      set_customer_order_archived: {
        Args: { p_order_id: string; p_archived: boolean; p_reason?: string | null }
        Returns: boolean
      }
      save_product_transport_quantity_rule: {
        Args: { p_rule_id: string | null; p_variation_id: string; p_unit: string; p_min_quantity: number; p_max_quantity: number | null; p_can_share_main: boolean; p_requires_dedicated: boolean; p_compatibility_group: string | null; p_active: boolean; p_admin_description: string; p_mode_ids: string[] }
        Returns: string
      }
      save_product_transport_quantity_rule_scoped: {
        Args: { p_rule_id: string | null; p_variation_id: string; p_unit: string; p_min_quantity: number; p_max_quantity: number | null; p_can_share_main: boolean; p_requires_dedicated: boolean; p_compatibility_group: string | null; p_active: boolean; p_admin_description: string; p_mode_ids: string[]; p_scope: "variation" | "market_product" | "global_product"; p_market_id: string | null }
        Returns: string
      }
      save_product_transport_rule: {
        Args: { p_variation_id: string; p_can_share_main: boolean; p_quantity_threshold: number | null; p_weight_threshold_kg: number | null; p_secondary_mode_id: string | null; p_requires_own_vehicle: boolean; p_can_share_secondary: boolean; p_compatibility_group: string | null; p_eligible_mode_ids: string[] }
        Returns: undefined
      }
      record_negotiated_delivery_fee: {
        Args: { p_amount: number; p_order_id: string }
        Returns: undefined
      }
      get_transport_options: {
        Args: { p_cart_snapshot: Json; p_market_id: string; p_quote_id: string; p_subtotal: number; p_transport_selections: Json }
        Returns: Json
      }
      buyer_has_order_with_driver: {
        Args: { _buyer_id: string; _driver_id: string }
        Returns: boolean
      }
      driver_can_see_buyer_profile: {
        Args: { _driver_user_id: string; _profile_user_id: string }
        Returns: boolean
      }
      get_available_balance: { Args: { _user_id: string }; Returns: number }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_wallet_balance: { Args: { _user_id: string }; Returns: number }
      get_wallet_balance_at: {
        Args: { _at: string; _user_id: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_driver_of_order: {
        Args: { _driver_id: string; _user_id: string }
        Returns: boolean
      }
      post_wallet_entry: {
        Args: {
          _amount: number
          _created_by: string
          _description: string
          _entry_type: string
          _locked?: boolean
          _reference_id: string
          _reference_type: string
          _user_id: string
        }
        Returns: string
      }
      refresh_product_promotions: { Args: never; Returns: undefined }
      seller_order_buyer_names: {
        Args: { _order_ids: string[] }
        Returns: {
          full_name: string
          order_id: string
        }[]
      }
      upsert_push_subscription: {
        Args: {
          _auth: string
          _endpoint: string
          _p256dh: string
          _user_agent: string
        }
        Returns: string
      }
      village_approve_proposal: {
        Args: { _proposal_id: string }
        Returns: string
      }
      village_create_order: {
        Args: { _items: Json; _order: Json }
        Returns: {
          id: string
          tracking_code: string
        }[]
      }
      village_generate_tracking_code: { Args: never; Returns: string }
      village_lookup_by_token: {
        Args: { _token: string }
        Returns: {
          buyer_phone: string
          orders: Json
        }[]
      }
      village_lookup_orders: {
        Args: { _code: string; _phone: string }
        Returns: {
          business_area_id: string
          buyer_name: string
          buyer_phone: string
          buyer_user_id: string | null
          commission: number
          commission_payer: string
          created_at: string
          delivery_description: string | null
          delivery_distance_km: number | null
          delivery_location: string | null
          district_id: string
          id: string
          notes: string | null
          payer_name: string | null
          payer_phone: string | null
          payer_same: boolean
          pricing_snapshot: Json
          receiver_name: string | null
          receiver_phone: string | null
          receiver_same: boolean
          refund_amount: number
          sector_id: string
          status: string
          subtotal: number
          total_paid: number
          tracking_code: string | null
          transport: number
          updated_at: string
          vendor_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "village_orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      village_mark_item_unavailable: {
        Args: { _comment: string; _item_id: string; _refund: number }
        Returns: undefined
      }
      village_track_items: {
        Args: { _order_ids: string[]; _phone: string }
        Returns: {
          comment: string | null
          created_at: string
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          refund_amount: number
          total: number
          unavailable: boolean
          unit: string
          unit_price: number
          vendor_product_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "village_order_items"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "seller"
        | "buyer"
        | "agent"
        | "driver"
        | "vendor"
        | "order_support"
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
    Enums: {
      app_role: [
        "admin",
        "seller",
        "buyer",
        "agent",
        "driver",
        "vendor",
        "order_support",
      ],
    },
  },
} as const
