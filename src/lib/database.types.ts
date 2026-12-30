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
    PostgrestVersion: "17.2"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_transfers: {
        Row: {
          amount: number
          created_at: string
          from_account_id: string | null
          from_external_id: string | null
          id: string
          notes: string | null
          occurred_on: string
          to_account_id: string | null
          to_external_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          from_account_id?: string | null
          from_external_id?: string | null
          id?: string
          notes?: string | null
          occurred_on?: string
          to_account_id?: string | null
          to_external_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          from_account_id?: string | null
          from_external_id?: string | null
          id?: string
          notes?: string | null
          occurred_on?: string
          to_account_id?: string | null
          to_external_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_transfers_from_fk"
            columns: ["from_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "account_transfers_to_fk"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      appointments: {
        Row: {
          at_time: string | null
          created_at: string
          doctor_id: string
          id: string
          item_id: string | null
          notes: string | null
          on_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at_time?: string | null
          created_at?: string
          doctor_id: string
          id?: string
          item_id?: string | null
          notes?: string | null
          on_date: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          at_time?: string | null
          created_at?: string
          doctor_id?: string
          id?: string
          item_id?: string | null
          notes?: string | null
          on_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_doctor_fk"
            columns: ["doctor_id", "user_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "appointments_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      bank_accounts: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          starting_amount: number
          starting_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          starting_amount?: number
          starting_on?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          starting_amount?: number
          starting_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bill_plans: {
        Row: {
          bill_id: string
          created_at: string
          due_on: string
          id: string
          planned_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bill_id: string
          created_at?: string
          due_on: string
          id?: string
          planned_on: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          bill_id?: string
          created_at?: string
          due_on?: string
          id?: string
          planned_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_plans_bill_fk"
            columns: ["bill_id", "user_id"]
            isOneToOne: false
            referencedRelation: "recurring_bills"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      books: {
        Row: {
          author: string | null
          color: string
          created_at: string
          finished_on: string | null
          id: string
          notes: string | null
          rating: number | null
          started_on: string | null
          status: Database["public"]["Enums"]["book_status"]
          title: string
          total_pages: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          color?: string
          created_at?: string
          finished_on?: string | null
          id?: string
          notes?: string | null
          rating?: number | null
          started_on?: string | null
          status?: Database["public"]["Enums"]["book_status"]
          title: string
          total_pages?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          author?: string | null
          color?: string
          created_at?: string
          finished_on?: string | null
          id?: string
          notes?: string | null
          rating?: number | null
          started_on?: string | null
          status?: Database["public"]["Enums"]["book_status"]
          title?: string
          total_pages?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          category: string
          created_at: string
          id: string
          monthly_limit: number
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          monthly_limit: number
          position?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          monthly_limit?: number
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      card_purchases: {
        Row: {
          amount: number
          card_id: string
          category: string | null
          created_at: string
          description: string
          first_invoice: string
          id: string
          installments: number
          kind: string
          last_invoice: string
          purchased_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          card_id: string
          category?: string | null
          created_at?: string
          description: string
          first_invoice: string
          id?: string
          installments?: number
          kind?: string
          last_invoice?: never
          purchased_on?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          card_id?: string
          category?: string | null
          created_at?: string
          description?: string
          first_invoice?: string
          id?: string
          installments?: number
          kind?: string
          last_invoice?: never
          purchased_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_purchases_card_fk"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "credit_cards"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      career_courses: {
        Row: {
          certificate_name: string | null
          certificate_path: string | null
          completed_on: string | null
          created_at: string
          hours: number | null
          id: string
          institution: string | null
          name: string
          progress: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_name?: string | null
          certificate_path?: string | null
          completed_on?: string | null
          created_at?: string
          hours?: number | null
          id?: string
          institution?: string | null
          name: string
          progress?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          certificate_name?: string | null
          certificate_path?: string | null
          completed_on?: string | null
          created_at?: string
          hours?: number | null
          id?: string
          institution?: string | null
          name?: string
          progress?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      career_feedbacks: {
        Row: {
          author: string
          content: string
          created_at: string
          id: string
          received_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author: string
          content: string
          created_at?: string
          id?: string
          received_on?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          author?: string
          content?: string
          created_at?: string
          id?: string
          received_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      career_review_reminders: {
        Row: {
          created_at: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "career_review_reminders_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      career_self_reviews: {
        Row: {
          created_at: string
          goal: string
          id: string
          month: string
          to_improve: string
          updated_at: string
          user_id: string
          went_well: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal?: string
          id?: string
          month: string
          to_improve?: string
          updated_at?: string
          user_id?: string
          went_well?: string
        }
        Update: {
          created_at?: string
          goal?: string
          id?: string
          month?: string
          to_improve?: string
          updated_at?: string
          user_id?: string
          went_well?: string
        }
        Relationships: []
      }
      contest_days_off: {
        Row: {
          contest_id: string
          created_at: string
          day: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contest_id: string
          created_at?: string
          day: string
          id?: string
          user_id?: string
        }
        Update: {
          contest_id?: string
          created_at?: string
          day?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contest_days_off_contest_fk"
            columns: ["contest_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contests"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      contest_subjects: {
        Row: {
          contest_id: string
          created_at: string
          id: string
          name: string
          position: number
          updated_at: string
          user_id: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          contest_id: string
          created_at?: string
          id?: string
          name: string
          position?: number
          updated_at?: string
          user_id?: string
          weight?: number | null
        }
        Update: {
          contest_id?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "contest_subjects_contest_fk"
            columns: ["contest_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contests"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      contest_topics: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          position: number
          studied_on: string | null
          study_item_id: string | null
          subject_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          position?: number
          studied_on?: string | null
          study_item_id?: string | null
          subject_id: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          position?: number
          studied_on?: string | null
          study_item_id?: string | null
          subject_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contest_topics_study_item_fk"
            columns: ["study_item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "contest_topics_subject_fk"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contest_subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      contests: {
        Row: {
          archived_at: string | null
          board: string | null
          created_at: string
          exam_date: string | null
          id: string
          name: string
          notes: string | null
          notice_url: string | null
          organization: string | null
          role: string | null
          study_minutes: number[]
          topic_minutes: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          board?: string | null
          created_at?: string
          exam_date?: string | null
          id?: string
          name: string
          notes?: string | null
          notice_url?: string | null
          organization?: string | null
          role?: string | null
          study_minutes?: number[]
          topic_minutes?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          board?: string | null
          created_at?: string
          exam_date?: string | null
          id?: string
          name?: string
          notes?: string | null
          notice_url?: string | null
          organization?: string | null
          role?: string | null
          study_minutes?: number[]
          topic_minutes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      course_deadlines: {
        Row: {
          course_id: string
          created_at: string
          id: string
          item_id: string
          kind: Database["public"]["Enums"]["deadline_kind"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          item_id: string
          kind?: Database["public"]["Enums"]["deadline_kind"]
          user_id?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          item_id?: string
          kind?: Database["public"]["Enums"]["deadline_kind"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_deadlines_course_fk"
            columns: ["course_id", "user_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "course_deadlines_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      courses: {
        Row: {
          archived_at: string | null
          code: string | null
          color: string
          created_at: string
          id: string
          name: string
          passing_grade: number
          position: number
          schedule: string | null
          status: Database["public"]["Enums"]["course_status"]
          teacher: string | null
          term: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code?: string | null
          color?: string
          created_at?: string
          id?: string
          name: string
          passing_grade?: number
          position?: number
          schedule?: string | null
          status?: Database["public"]["Enums"]["course_status"]
          teacher?: string | null
          term?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          code?: string | null
          color?: string
          created_at?: string
          id?: string
          name?: string
          passing_grade?: number
          position?: number
          schedule?: string | null
          status?: Database["public"]["Enums"]["course_status"]
          teacher?: string | null
          term?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_cards: {
        Row: {
          cashback_balance: number
          closing_day: number
          created_at: string
          credit_limit: number | null
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cashback_balance?: number
          closing_day: number
          created_at?: string
          credit_limit?: number | null
          id?: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          cashback_balance?: number
          closing_day?: number
          created_at?: string
          credit_limit?: number | null
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      diet_settings: {
        Row: {
          glass_ml: number
          updated_at: string
          user_id: string
          water_goal_ml: number
        }
        ComputedFields: never
        Insert: {
          glass_ml?: number
          updated_at?: string
          user_id?: string
          water_goal_ml?: number
        }
        Update: {
          glass_ml?: number
          updated_at?: string
          user_id?: string
          water_goal_ml?: number
        }
        Relationships: []
      }
      doctors: {
        Row: {
          contact: string | null
          created_at: string
          doctor_name: string | null
          id: string
          interval_months: number | null
          notes: string | null
          return_item_id: string | null
          specialty: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          created_at?: string
          doctor_name?: string | null
          id?: string
          interval_months?: number | null
          notes?: string | null
          return_item_id?: string | null
          specialty: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          contact?: string | null
          created_at?: string
          doctor_name?: string | null
          id?: string
          interval_months?: number | null
          notes?: string | null
          return_item_id?: string | null
          specialty?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctors_return_item_fk"
            columns: ["return_item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      financial_goals: {
        Row: {
          achieved_at: string | null
          archived_at: string | null
          color: string
          created_at: string
          id: string
          name: string
          position: number
          starting_amount: number
          target_amount: number
          target_date: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          archived_at?: string | null
          color?: string
          created_at?: string
          id?: string
          name: string
          position?: number
          starting_amount?: number
          target_amount: number
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          achieved_at?: string | null
          archived_at?: string | null
          color?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
          starting_amount?: number
          target_amount?: number
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      goal_checkins: {
        Row: {
          checked_on: string
          created_at: string
          goal_id: string
          id: string
          note: string | null
          updated_at: string
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          checked_on?: string
          created_at?: string
          goal_id: string
          id?: string
          note?: string | null
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Update: {
          checked_on?: string
          created_at?: string
          goal_id?: string
          id?: string
          note?: string | null
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "goal_checkins_goal_fk"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      goals: {
        Row: {
          achieved_on: string | null
          area: Database["public"]["Enums"]["item_area"]
          created_at: string
          description: string | null
          financial_goal_id: string | null
          habit_item_id: string | null
          id: string
          parent_id: string | null
          period: Database["public"]["Enums"]["goal_period"]
          period_start: string
          position: number
          source: Database["public"]["Enums"]["goal_source"]
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_on?: string | null
          area?: Database["public"]["Enums"]["item_area"]
          created_at?: string
          description?: string | null
          financial_goal_id?: string | null
          habit_item_id?: string | null
          id?: string
          parent_id?: string | null
          period: Database["public"]["Enums"]["goal_period"]
          period_start: string
          position?: number
          source?: Database["public"]["Enums"]["goal_source"]
          target_value?: number | null
          title: string
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          achieved_on?: string | null
          area?: Database["public"]["Enums"]["item_area"]
          created_at?: string
          description?: string | null
          financial_goal_id?: string | null
          habit_item_id?: string | null
          id?: string
          parent_id?: string | null
          period?: Database["public"]["Enums"]["goal_period"]
          period_start?: string
          position?: number
          source?: Database["public"]["Enums"]["goal_source"]
          target_value?: number | null
          title?: string
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_financial_fk"
            columns: ["financial_goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "financial_goals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "goals_habit_fk"
            columns: ["habit_item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "goals_parent_fk"
            columns: ["parent_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      google_calendar_events: {
        Row: {
          calendar_id: string
          end_time: string | null
          ends_on: string
          event_id: string
          link: string | null
          start_time: string | null
          starts_on: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          end_time?: string | null
          ends_on: string
          event_id: string
          link?: string | null
          start_time?: string | null
          starts_on: string
          title: string
          user_id: string
        }
        Update: {
          calendar_id?: string
          end_time?: string | null
          ends_on?: string
          event_id?: string
          link?: string | null
          start_time?: string | null
          starts_on?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_calendar_events_user_id_calendar_id_fkey"
            columns: ["user_id", "calendar_id"]
            isOneToOne: false
            referencedRelation: "google_calendars"
            referencedColumns: ["user_id", "calendar_id"]
          },
        ]
      }
      google_calendars: {
        Row: {
          calendar_id: string
          color: string | null
          name: string
          user_id: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          calendar_id: string
          color?: string | null
          name: string
          user_id: string
          visible?: boolean
        }
        Update: {
          calendar_id?: string
          color?: string | null
          name?: string
          user_id?: string
          visible?: boolean
        }
        Relationships: []
      }
      grades: {
        Row: {
          course_id: string
          created_at: string
          graded_on: string | null
          id: string
          position: number
          score: number | null
          title: string
          updated_at: string
          user_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          graded_on?: string | null
          id?: string
          position?: number
          score?: number | null
          title: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Update: {
          course_id?: string
          created_at?: string
          graded_on?: string | null
          id?: string
          position?: number
          score?: number | null
          title?: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "grades_course_fk"
            columns: ["course_id", "user_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      inbox: {
        Row: {
          area: Database["public"]["Enums"]["item_area"] | null
          content: string
          created_at: string
          id: string
          remind_at: string | null
          rrule: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area?: Database["public"]["Enums"]["item_area"] | null
          content: string
          created_at?: string
          id?: string
          remind_at?: string | null
          rrule?: string | null
          user_id?: string
        }
        Update: {
          area?: Database["public"]["Enums"]["item_area"] | null
          content?: string
          created_at?: string
          id?: string
          remind_at?: string | null
          rrule?: string | null
          user_id?: string
        }
        Relationships: []
      }
      item_completions: {
        Row: {
          completed_at: string
          id: string
          item_id: string
          occurrence_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id?: string
          item_id: string
          occurrence_date: string
          user_id?: string
        }
        Update: {
          completed_at?: string
          id?: string
          item_id?: string
          occurrence_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_completions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          archived_at: string | null
          area: Database["public"]["Enums"]["item_area"]
          created_at: string
          date: string | null
          end_time: string | null
          extra_reminder_minutes: number[] | null
          id: string
          is_priority: boolean
          kind: Database["public"]["Enums"]["item_kind"]
          notes: string | null
          reminder_minutes: number | null
          rrule: string | null
          start_time: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          area?: Database["public"]["Enums"]["item_area"]
          created_at?: string
          date?: string | null
          end_time?: string | null
          extra_reminder_minutes?: number[] | null
          id?: string
          is_priority?: boolean
          kind?: Database["public"]["Enums"]["item_kind"]
          notes?: string | null
          reminder_minutes?: number | null
          rrule?: string | null
          start_time?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          area?: Database["public"]["Enums"]["item_area"]
          created_at?: string
          date?: string | null
          end_time?: string | null
          extra_reminder_minutes?: number[] | null
          id?: string
          is_priority?: boolean
          kind?: Database["public"]["Enums"]["item_kind"]
          notes?: string | null
          reminder_minutes?: number | null
          rrule?: string | null
          start_time?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          content: NonNullable<Json>
          content_text: string
          created_at: string
          entry_date: string
          id: string
          is_important: boolean
          search: unknown
          tags: string[]
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          content_text?: string
          created_at?: string
          entry_date?: string
          id?: string
          is_important?: boolean
          search?: never
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          content?: NonNullable<Json>
          content_text?: string
          created_at?: string
          entry_date?: string
          id?: string
          is_important?: boolean
          search?: never
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      materials: {
        Row: {
          course_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["material_kind"]
          mime_type: string | null
          size_bytes: number | null
          storage_path: string | null
          title: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["material_kind"]
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          title: string
          url?: string | null
          user_id?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["material_kind"]
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          title?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_course_fk"
            columns: ["course_id", "user_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      meal_checks: {
        Row: {
          created_at: string
          day: string
          meal_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          meal_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          day?: string
          meal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_checks_meal_fk"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      meals: {
        Row: {
          at_time: string
          created_at: string
          id: string
          name: string
          notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at_time: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          at_time?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notebook_pages: {
        Row: {
          content: NonNullable<Json>
          content_text: string
          course_id: string
          created_at: string
          id: string
          page_date: string
          position: number
          search: unknown
          tag: Database["public"]["Enums"]["notebook_tag"] | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          content_text?: string
          course_id: string
          created_at?: string
          id?: string
          page_date?: string
          position?: number
          search?: never
          tag?: Database["public"]["Enums"]["notebook_tag"] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          content?: NonNullable<Json>
          content_text?: string
          course_id?: string
          created_at?: string
          id?: string
          page_date?: string
          position?: number
          search?: never
          tag?: Database["public"]["Enums"]["notebook_tag"] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notebook_pages_course_fk"
            columns: ["course_id", "user_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      practice_courses: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          goal_unit: Database["public"]["Enums"]["practice_goal_unit"]
          id: string
          kind: Database["public"]["Enums"]["practice_kind"]
          name: string
          platform: string | null
          position: number
          updated_at: string
          user_id: string
          weekly_goal: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          goal_unit?: Database["public"]["Enums"]["practice_goal_unit"]
          id?: string
          kind?: Database["public"]["Enums"]["practice_kind"]
          name: string
          platform?: string | null
          position?: number
          updated_at?: string
          user_id?: string
          weekly_goal: number
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          goal_unit?: Database["public"]["Enums"]["practice_goal_unit"]
          id?: string
          kind?: Database["public"]["Enums"]["practice_kind"]
          name?: string
          platform?: string | null
          position?: number
          updated_at?: string
          user_id?: string
          weekly_goal?: number
        }
        Relationships: []
      }
      practice_logs: {
        Row: {
          course_id: string
          created_at: string
          id: string
          lessons: number | null
          minutes: number | null
          note: string | null
          practiced_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          lessons?: number | null
          minutes?: number | null
          note?: string | null
          practiced_on?: string
          user_id?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          lessons?: number | null
          minutes?: number | null
          note?: string | null
          practiced_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_logs_course_fk"
            columns: ["course_id", "user_id"]
            isOneToOne: false
            referencedRelation: "practice_courses"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          notify_daily_summary: boolean
          notify_reminders: boolean
          theme: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          notify_daily_summary?: boolean
          notify_reminders?: boolean
          theme?: string
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          notify_daily_summary?: boolean
          notify_reminders?: boolean
          theme?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_tasks: {
        Row: {
          created_at: string
          done_on: string | null
          id: string
          item_id: string | null
          position: number
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_on?: string | null
          id?: string
          item_id?: string | null
          position?: number
          project_id: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          done_on?: string | null
          id?: string
          item_id?: string | null
          position?: number
          project_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "project_tasks_project_fk"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      projects: {
        Row: {
          completed_on: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          position: number
          status: Database["public"]["Enums"]["project_status"]
          tags: string[]
          target_date: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_on?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          position?: number
          status?: Database["public"]["Enums"]["project_status"]
          tags?: string[]
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          completed_on?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          position?: number
          status?: Database["public"]["Enums"]["project_status"]
          tags?: string[]
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      question_logs: {
        Row: {
          correct: number
          created_at: string
          id: string
          logged_on: string
          source: string | null
          subject_id: string
          topic_id: string | null
          user_id: string
          wrong: number
        }
        ComputedFields: never
        Insert: {
          correct?: number
          created_at?: string
          id?: string
          logged_on?: string
          source?: string | null
          subject_id: string
          topic_id?: string | null
          user_id?: string
          wrong?: number
        }
        Update: {
          correct?: number
          created_at?: string
          id?: string
          logged_on?: string
          source?: string | null
          subject_id?: string
          topic_id?: string | null
          user_id?: string
          wrong?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_logs_subject_fk"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contest_subjects"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "question_logs_topic_fk"
            columns: ["topic_id", "subject_id"]
            isOneToOne: false
            referencedRelation: "contest_topics"
            referencedColumns: ["id", "subject_id"]
          },
        ]
      }
      reading_logs: {
        Row: {
          book_id: string
          created_at: string
          id: string
          note: string | null
          page: number | null
          percent: number | null
          read_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          created_at?: string
          id?: string
          note?: string | null
          page?: number | null
          percent?: number | null
          read_on?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          book_id?: string
          created_at?: string
          id?: string
          note?: string | null
          page?: number | null
          percent?: number | null
          read_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_logs_book_fk"
            columns: ["book_id", "user_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      recurring_bills: {
        Row: {
          amount: number
          card_id: string | null
          category: string | null
          created_at: string
          due_day: number | null
          id: string
          installments: number | null
          item_id: string
          last_installment: string | null
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          card_id?: string | null
          category?: string | null
          created_at?: string
          due_day?: number | null
          id?: string
          installments?: number | null
          item_id: string
          last_installment?: string | null
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          card_id?: string | null
          category?: string | null
          created_at?: string
          due_day?: number | null
          id?: string
          installments?: number | null
          item_id?: string
          last_installment?: string | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_bills_card_fk"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "credit_cards"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "recurring_bills_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      savings_pots: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          starting_amount: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          starting_amount?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          starting_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      schedule_adjustments: {
        Row: {
          changes: NonNullable<Json>
          contest_id: string
          created_at: string
          id: string
          mode: string
          params: NonNullable<Json>
          seq: number
          undone_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changes?: NonNullable<Json>
          contest_id: string
          created_at?: string
          id?: string
          mode: string
          params?: NonNullable<Json>
          seq?: never
          undone_at?: string | null
          user_id?: string
        }
        Update: {
          changes?: NonNullable<Json>
          contest_id?: string
          created_at?: string
          id?: string
          mode?: string
          params?: NonNullable<Json>
          seq?: never
          undone_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_adjustments_contest_fk"
            columns: ["contest_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contests"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      shopping_items: {
        Row: {
          category: string | null
          checked_at: string | null
          created_at: string
          id: string
          meal_id: string | null
          name: string
          position: number
          quantity: string | null
          skincare_product_id: string | null
          source: Database["public"]["Enums"]["shopping_source"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          checked_at?: string | null
          created_at?: string
          id?: string
          meal_id?: string | null
          name: string
          position?: number
          quantity?: string | null
          skincare_product_id?: string | null
          source?: Database["public"]["Enums"]["shopping_source"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string | null
          checked_at?: string | null
          created_at?: string
          id?: string
          meal_id?: string | null
          name?: string
          position?: number
          quantity?: string | null
          skincare_product_id?: string | null
          source?: Database["public"]["Enums"]["shopping_source"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_items_meal_fk"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "shopping_items_skincare_fk"
            columns: ["skincare_product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "skincare_products"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      skincare_checks: {
        Row: {
          created_at: string
          day: string
          step_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          step_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          day?: string
          step_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skincare_checks_step_fk"
            columns: ["step_id", "user_id"]
            isOneToOne: false
            referencedRelation: "skincare_steps"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      skincare_products: {
        Row: {
          brand: string | null
          created_at: string
          expires_on: string | null
          finished_on: string | null
          id: string
          name: string
          notes: string | null
          opened_on: string | null
          pao_months: number | null
          running_low: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          created_at?: string
          expires_on?: string | null
          finished_on?: string | null
          id?: string
          name: string
          notes?: string | null
          opened_on?: string | null
          pao_months?: number | null
          running_low?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          brand?: string | null
          created_at?: string
          expires_on?: string | null
          finished_on?: string | null
          id?: string
          name?: string
          notes?: string | null
          opened_on?: string | null
          pao_months?: number | null
          running_low?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      skincare_steps: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          product_id: string | null
          routine: Database["public"]["Enums"]["skincare_routine"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          product_id?: string | null
          routine: Database["public"]["Enums"]["skincare_routine"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          product_id?: string | null
          routine?: Database["public"]["Enums"]["skincare_routine"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skincare_steps_product_fk"
            columns: ["product_id", "user_id"]
            isOneToOne: false
            referencedRelation: "skincare_products"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      topic_reviews: {
        Row: {
          created_at: string
          id: string
          interval_days: number
          item_id: string
          topic_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          interval_days: number
          item_id: string
          topic_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          interval_days?: number
          item_id?: string
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_reviews_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "topic_reviews_topic_fk"
            columns: ["topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contest_topics"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string | null
          amount: number
          bill_due_on: string | null
          bill_id: string | null
          category: string | null
          created_at: string
          description: string
          external_id: string | null
          goal_id: string | null
          id: string
          is_reserve: boolean
          kind: Database["public"]["Enums"]["transaction_kind"]
          notes: string | null
          occurred_on: string
          pot_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          bill_due_on?: string | null
          bill_id?: string | null
          category?: string | null
          created_at?: string
          description: string
          external_id?: string | null
          goal_id?: string | null
          id?: string
          is_reserve?: boolean
          kind: Database["public"]["Enums"]["transaction_kind"]
          notes?: string | null
          occurred_on?: string
          pot_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          bill_due_on?: string | null
          bill_id?: string | null
          category?: string | null
          created_at?: string
          description?: string
          external_id?: string | null
          goal_id?: string | null
          id?: string
          is_reserve?: boolean
          kind?: Database["public"]["Enums"]["transaction_kind"]
          notes?: string | null
          occurred_on?: string
          pot_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_fk"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_bill_fk"
            columns: ["bill_id", "user_id"]
            isOneToOne: false
            referencedRelation: "recurring_bills"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_goal_fk"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "financial_goals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_pot_fk"
            columns: ["pot_id", "user_id"]
            isOneToOne: false
            referencedRelation: "savings_pots"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      water_days: {
        Row: {
          day: string
          goal_ml: number
          ml: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          goal_ml: number
          ml?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          day?: string
          goal_ml?: number
          ml?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      weekly_review_reminders: {
        Row: {
          created_at: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_review_reminders_item_fk"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      weekly_reviews: {
        Row: {
          created_at: string
          id: string
          learnings: string
          priorities: string
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learnings?: string
          priorities?: string
          updated_at?: string
          user_id?: string
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          learnings?: string
          priorities?: string
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          created_at: string
          goal_id: string | null
          id: string
          name: string
          notes: string | null
          position: number
          price: number
          priority: Database["public"]["Enums"]["wishlist_priority"]
          purchased_at: string | null
          saved_amount: number
          transaction_id: string | null
          updated_at: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal_id?: string | null
          id?: string
          name: string
          notes?: string | null
          position?: number
          price: number
          priority?: Database["public"]["Enums"]["wishlist_priority"]
          purchased_at?: string | null
          saved_amount?: number
          transaction_id?: string | null
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          goal_id?: string | null
          id?: string
          name?: string
          notes?: string | null
          position?: number
          price?: number
          priority?: Database["public"]["Enums"]["wishlist_priority"]
          purchased_at?: string | null
          saved_amount?: number
          transaction_id?: string | null
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_goal_fk"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "financial_goals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "wishlist_items_transaction_fk"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_exercises: {
        Row: {
          created_at: string
          id: string
          name: string
          notes: string | null
          position: number
          target_reps: string | null
          target_sets: number | null
          updated_at: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          position?: number
          target_reps?: string | null
          target_sets?: number | null
          updated_at?: string
          user_id?: string
          weekday: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          position?: number
          target_reps?: string | null
          target_sets?: number | null
          updated_at?: string
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      workout_sets: {
        Row: {
          created_at: string
          done_on: string
          exercise_id: string | null
          exercise_name: string
          id: string
          load_kg: number | null
          reps: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_on?: string
          exercise_id?: string | null
          exercise_name: string
          id?: string
          load_kg?: number | null
          reps: number
          user_id?: string
        }
        Update: {
          created_at?: string
          done_on?: string
          exercise_id?: string | null
          exercise_name?: string
          id?: string
          load_kg?: number | null
          reps?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_exercise_fk"
            columns: ["exercise_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_exercises"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_balances: {
        Args: { p_until: string }
        Returns: {
          account_id: string
          balance: number
        }[]
      }
      add_water: {
        Args: { p_day: string; p_delta_ml: number }
        Returns: {
          day: string
          goal_ml: number
          ml: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "water_days"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      adjust_contest_schedule: {
        Args: {
          p_apply?: boolean
          p_contest_id: string
          p_dates?: string[]
          p_days?: number
          p_from?: string
          p_mode: string
        }
        Returns: Json
      }
      bill_rrule: { Args: { p_due_day: number }; Returns: string }
      card_invoice_total: {
        Args: { p_card_id: string; p_date: string }
        Returns: number
      }
      claim_notification: {
        Args: {
          p_scheduled_for: string
          p_source_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      create_card_bill: {
        Args: {
          p_card_id: string
          p_due_day: number
          p_first_due: string
          p_name: string
          p_remind_days: number
        }
        Returns: undefined
      }
      create_course_deadline: {
        Args: {
          p_course_id: string
          p_date: string
          p_kind?: Database["public"]["Enums"]["deadline_kind"]
          p_notes?: string
          p_remind_days?: number[]
          p_start_time?: string
          p_title: string
        }
        Returns: {
          course_id: string
          created_at: string
          id: string
          item_id: string
          kind: Database["public"]["Enums"]["deadline_kind"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "course_deadlines"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_credit_card: {
        Args: {
          p_cashback_balance?: number
          p_closing_day: number
          p_credit_limit?: number
          p_due_day: number
          p_first_due: string
          p_name: string
          p_remind_days?: number
        }
        Returns: {
          cashback_balance: number
          closing_day: number
          created_at: string
          credit_limit: number | null
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "credit_cards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_one_off_bill: {
        Args: {
          p_amount: number
          p_category?: string
          p_due_on: string
          p_name: string
          p_planned_on?: string
          p_remind_days?: number
        }
        Returns: {
          amount: number
          card_id: string | null
          category: string | null
          created_at: string
          due_day: number | null
          id: string
          installments: number | null
          item_id: string
          last_installment: string | null
          name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "recurring_bills"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_project_task: {
        Args: { p_date?: string; p_project_id: string; p_title: string }
        Returns: {
          created_at: string
          done_on: string | null
          id: string
          item_id: string | null
          position: number
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "project_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_recurring_bill: {
        Args: {
          p_amount: number
          p_category?: string
          p_due_day: number
          p_first_due: string
          p_installments?: number
          p_last_installment?: string
          p_name: string
          p_remind_days?: number
        }
        Returns: {
          amount: number
          card_id: string | null
          category: string | null
          created_at: string
          due_day: number | null
          id: string
          installments: number | null
          item_id: string
          last_installment: string | null
          name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "recurring_bills"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      default_account_id: { Args: Record<PropertyKey, never>; Returns: string }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      drop_push_subscription: { Args: { p_id: string }; Returns: undefined }
      enable_review_reminder: {
        Args: { p_first: string }
        Returns: {
          created_at: string
          item_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "career_review_reminders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enable_weekly_review_reminder: {
        Args: { p_first: string }
        Returns: {
          created_at: string
          item_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "weekly_review_reminders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      google_calendar_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      google_claim: { Args: Record<PropertyKey, never>; Returns: Json }
      google_claim_reads: { Args: Record<PropertyKey, never>; Returns: Json }
      google_connect: {
        Args: {
          p_can_read?: boolean
          p_refresh_token: string
          p_time_zone: string
          p_user_id: string
        }
        Returns: undefined
      }
      google_connection: { Args: { p_user_id: string }; Returns: Json }
      google_disconnect: { Args: { p_user_id: string }; Returns: undefined }
      google_finish: {
        Args: { p_outcome: string; p_user_id: string; p_version: number }
        Returns: undefined
      }
      google_finish_read: {
        Args: { p_outcome: string; p_user_id: string }
        Returns: undefined
      }
      google_replace_events: {
        Args: { p_calendar_id: string; p_events: Json; p_user_id: string }
        Returns: undefined
      }
      google_save_calendars: {
        Args: { p_calendars: Json; p_user_id: string }
        Returns: Json
      }
      google_save_event: {
        Args: { p_hash: string; p_item_id: string; p_user_id: string }
        Returns: undefined
      }
      google_set_calendar: {
        Args: { p_calendar_id: string; p_user_id: string }
        Returns: undefined
      }
      google_show_calendar: {
        Args: { p_calendar_id: string; p_visible: boolean }
        Returns: undefined
      }
      google_start: {
        Args: { p_redirect_uri: string; p_state: string; p_user_id: string }
        Returns: undefined
      }
      google_take_state: {
        Args: { p_state: string; p_user_id: string }
        Returns: string
      }
      import_card_purchases: {
        Args: { p_card_id: string; p_purchases: Json; p_replace?: string[] }
        Returns: number
      }
      import_statement: {
        Args: { p_account_id: string | null; p_replace?: string[]; p_rows: Json }
        Returns: number
      }
      is_bill_due_date: {
        Args: { p_date: string; p_due_day: number }
        Returns: boolean
      }
      month_last_day: { Args: { p_date: string }; Returns: string }
      move_project: {
        Args: {
          p_before?: string
          p_id: string
          p_status: Database["public"]["Enums"]["project_status"]
          p_today: string
        }
        Returns: undefined
      }
      next_free_day: {
        Args: { p_day: string; p_days_off: string[]; p_minutes: number[] }
        Returns: string
      }
      organize_inbox_entry: {
        Args: {
          p_area?: Database["public"]["Enums"]["item_area"]
          p_date?: string
          p_end_time?: string
          p_entry_id: string
          p_kind: Database["public"]["Enums"]["item_kind"]
          p_notes?: string
          p_reminder_minutes?: number
          p_rrule?: string
          p_start_time?: string
          p_title: string
        }
        Returns: {
          archived_at: string | null
          area: Database["public"]["Enums"]["item_area"]
          created_at: string
          date: string | null
          end_time: string | null
          extra_reminder_minutes: number[] | null
          id: string
          is_priority: boolean
          kind: Database["public"]["Enums"]["item_kind"]
          notes: string | null
          reminder_minutes: number | null
          rrule: string | null
          start_time: string | null
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      purchase_wishlist_item: {
        Args: { p_amount?: number; p_id: string; p_on?: string }
        Returns: string
      }
      push_secret_matches: { Args: { p_secret: string }; Returns: boolean }
      push_targets: { Args: Record<PropertyKey, never>; Returns: Json }
      release_notification: {
        Args: {
          p_scheduled_for: string
          p_source_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      review_is_done: { Args: { p_item_id: string }; Returns: boolean }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_time_zone: string
        }
        Returns: undefined
      }
      search_notebook: {
        Args: {
          p_limit?: number
          p_query?: string
          p_tag?: Database["public"]["Enums"]["notebook_tag"]
        }
        Returns: {
          course_code: string
          course_color: string
          course_id: string
          course_name: string
          id: string
          page_date: string
          snippet: string
          tag: Database["public"]["Enums"]["notebook_tag"]
          title: string
          updated_at: string
        }[]
      }
      plan_topic: {
        Args: { p_date: string; p_topic_id: string }
        Returns: undefined
      }
      set_topic_studied: {
        Args: { p_studied_on: string; p_topic_id: string }
        Returns: undefined
      }
      sync_doctor_return: { Args: { p_doctor_id: string }; Returns: undefined }
      undo_schedule_adjustment: {
        Args: { p_adjustment_id: string }
        Returns: Json
      }
      undo_wishlist_purchase: { Args: { p_id: string }; Returns: undefined }
      update_credit_card: {
        Args: {
          p_cashback_balance?: number
          p_closing_day: number
          p_credit_limit?: number
          p_due_day: number
          p_id: string
          p_name: string
          p_next_due: string
        }
        Returns: {
          cashback_balance: number
          closing_day: number
          created_at: string
          credit_limit: number | null
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "credit_cards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_one_off_bill: {
        Args: {
          p_amount: number
          p_category?: string
          p_due_on: string
          p_id: string
          p_name: string
        }
        Returns: {
          amount: number
          card_id: string | null
          category: string | null
          created_at: string
          due_day: number | null
          id: string
          installments: number | null
          item_id: string
          last_installment: string | null
          name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "recurring_bills"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_project_task: {
        Args: { p_date?: string; p_id: string; p_title: string }
        Returns: {
          created_at: string
          done_on: string | null
          id: string
          item_id: string | null
          position: number
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "project_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_recurring_bill: {
        Args: {
          p_amount: number
          p_category?: string
          p_due_day: number
          p_id: string
          p_installments?: number
          p_last_installment?: string
          p_name: string
          p_next_due?: string
        }
        Returns: {
          amount: number
          card_id: string | null
          category: string | null
          created_at: string
          due_day: number | null
          id: string
          installments: number | null
          item_id: string
          last_installment: string | null
          name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "recurring_bills"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      book_status: "quero_ler" | "lendo" | "lido"
      course_status: "cursando" | "concluida" | "trancada"
      deadline_kind: "prova" | "trabalho" | "outro"
      goal_period: "ano" | "mes"
      goal_source: "manual" | "habito" | "financeiro" | "leitura"
      item_area:
        | "geral"
        | "agenda"
        | "estudos"
        | "financeiro"
        | "saude"
        | "projetos"
        | "biblioteca"
        | "metas"
        | "diario"
      item_kind: "tarefa" | "evento" | "lembrete" | "habito"
      material_kind: "arquivo" | "link"
      notebook_tag: "aula" | "resumo" | "trabalho"
      practice_goal_unit: "minutos" | "licoes"
      practice_kind: "idioma" | "curso"
      project_status: "ideia" | "em_andamento" | "pausado" | "concluido"
      shopping_source: "avulso" | "skincare" | "dieta"
      skincare_routine: "manha" | "noite"
      transaction_kind: "entrada" | "saida"
      wishlist_priority: "alta" | "media" | "baixa"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      book_status: ["quero_ler", "lendo", "lido"],
      course_status: ["cursando", "concluida", "trancada"],
      deadline_kind: ["prova", "trabalho", "outro"],
      goal_period: ["ano", "mes"],
      goal_source: ["manual", "habito", "financeiro", "leitura"],
      item_area: [
        "geral",
        "agenda",
        "estudos",
        "financeiro",
        "saude",
        "projetos",
        "biblioteca",
        "metas",
        "diario",
      ],
      item_kind: ["tarefa", "evento", "lembrete", "habito"],
      material_kind: ["arquivo", "link"],
      notebook_tag: ["aula", "resumo", "trabalho"],
      practice_goal_unit: ["minutos", "licoes"],
      practice_kind: ["idioma", "curso"],
      project_status: ["ideia", "em_andamento", "pausado", "concluido"],
      shopping_source: ["avulso", "skincare", "dieta"],
      skincare_routine: ["manha", "noite"],
      transaction_kind: ["entrada", "saida"],
      wishlist_priority: ["alta", "media", "baixa"],
    },
  },
} as const
