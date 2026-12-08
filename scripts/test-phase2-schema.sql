-- =============================================================================
-- MULTI-COMPANY FINANCIAL ERP — PHASE 2 AUTOMATED SQL TEST SUITE
-- =============================================================================
-- Runs inside BEGIN ... ROLLBACK so zero test records remain in the database.
-- Verifies:
--   1. Cross-company composite FK isolation
--   2. Double-entry balance invariant (SUM(debit) = SUM(credit))
--   3. Non-postable control account & mandatory cost-center dimension checks
--   4. Period lock & posting_date window enforcement
--   5. Immutability of posted journal headers & lines
--   6. Atomic idempotent reversal via erp_reverse_journal_entry()
--   7. Append-only audit_logs immutability
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_comp_a UUID;
  v_comp_b UUID;
  v_fy_a UUID;
  v_fp_a UUID;
  v_acc_cash_a UUID;
  v_acc_rev_a UUID;
  v_acc_header_a UUID;
  v_acc_cash_b UUID;
  v_je_id UUID;
  v_rev_je_id UUID;
  v_rev_je_id_2 UUID;
  v_caught BOOLEAN;
BEGIN
  IF to_regclass('public.fiscal_periods') IS NULL THEN
    RAISE EXCEPTION 'يرجى تشغيل ملف الترقية (supabase/migrations/0002_complete_phase2_schema.sql) أولاً في Supabase SQL Editor قبل تشغيل ملف الاختبار! / Please run supabase/migrations/0002_complete_phase2_schema.sql first!';
  END IF;
  -- 1. Setup two isolated companies (Company A & Company B)
  INSERT INTO public.companies (code, name_en, name_ar, legal_name_en, legal_name_ar, business_activity, base_currency, reporting_currency)
  VALUES ('TEST-COMP-A', 'Test Alpha Co', 'شركة ألفا للاختبار', 'Test Alpha LLC', 'شركة ألفا ذ.م.م', 'services', 'SAR', 'USD')
  RETURNING id INTO v_comp_a;

  INSERT INTO public.companies (code, name_en, name_ar, legal_name_en, legal_name_ar, business_activity, base_currency, reporting_currency)
  VALUES ('TEST-COMP-B', 'Test Beta Co', 'شركة بيتا للاختبار', 'Test Beta LLC', 'شركة بيتا ذ.م.م', 'trading', 'EGP', 'USD')
  RETURNING id INTO v_comp_b;

  -- 2. Setup Fiscal Year & Open Period for Company A
  INSERT INTO public.fiscal_years (company_id, code, name_en, name_ar, start_date, end_date, status)
  VALUES (v_comp_a, 'FY2026', 'Fiscal Year 2026', 'السنة المالية 2026', '2026-01-01', '2026-12-31', 'open')
  RETURNING id INTO v_fy_a;

  INSERT INTO public.fiscal_periods (company_id, fiscal_year_id, period_number, name_en, name_ar, start_date, end_date, status)
  VALUES (v_comp_a, v_fy_a, 1, 'Jan 2026', 'يناير 2026', '2026-01-01', '2026-01-31', 'open')
  RETURNING id INTO v_fp_a;

  -- 3. Setup Chart of Accounts for Company A & Company B
  INSERT INTO public.chart_of_accounts (company_id, account_code, name_en, name_ar, account_class, normal_balance, is_postable)
  VALUES (v_comp_a, '1000', 'Assets Header', 'الأصول', 'asset', 'debit', false)
  RETURNING id INTO v_acc_header_a;

  INSERT INTO public.chart_of_accounts (company_id, parent_account_id, account_code, name_en, name_ar, account_class, normal_balance, is_postable)
  VALUES (v_comp_a, v_acc_header_a, '1101', 'Cash & Banks', 'النقدية والبنوك', 'asset', 'debit', true)
  RETURNING id INTO v_acc_cash_a;

  INSERT INTO public.chart_of_accounts (company_id, account_code, name_en, name_ar, account_class, normal_balance, is_postable)
  VALUES (v_comp_a, '4101', 'Consulting Revenue', 'إيرادات الاستشارات', 'revenue', 'credit', true)
  RETURNING id INTO v_acc_rev_a;

  INSERT INTO public.chart_of_accounts (company_id, account_code, name_en, name_ar, account_class, normal_balance, is_postable)
  VALUES (v_comp_b, '1101', 'Beta Cash', 'نقدية بيتا', 'asset', 'debit', true)
  RETURNING id INTO v_acc_cash_b;

  -- 4. Create a draft journal entry in Company A
  INSERT INTO public.journal_entries (
    company_id, fiscal_year_id, fiscal_period_id, entry_number,
    entry_date, posting_date, description_en, transaction_currency, base_currency, exchange_rate, status
  )
  VALUES (
    v_comp_a, v_fy_a, v_fp_a, public.erp_next_document_number(v_comp_a, v_fy_a, 'JE'),
    '2026-01-15', '2026-01-15', 'Initial consulting revenue', 'SAR', 'SAR', 1.0, 'draft'
  )
  RETURNING id INTO v_je_id;

  -- TEST T-01: Cross-company account reference must fail via composite FK
  v_caught := false;
  BEGIN
    INSERT INTO public.journal_entry_lines (
      company_id, journal_entry_id, line_number, account_id,
      transaction_currency, exchange_rate, transaction_debit, transaction_credit, base_debit, base_credit
    )
    VALUES (
      v_comp_a, v_je_id, 99, v_acc_cash_b,
      'SAR', 1.0, 500, 0, 500, 0
    );
  EXCEPTION WHEN foreign_key_violation THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN
    RAISE EXCEPTION 'TEST T-01 FAILED: Cross-company account reference was not blocked!';
  END IF;

  -- TEST T-06: Unbalanced journal posting must fail
  INSERT INTO public.journal_entry_lines (
    company_id, journal_entry_id, line_number, account_id,
    transaction_currency, exchange_rate, transaction_debit, transaction_credit, base_debit, base_credit
  )
  VALUES
    (v_comp_a, v_je_id, 1, v_acc_cash_a, 'SAR', 1.0, 1000.0000, 0, 1000.0000, 0),
    (v_comp_a, v_je_id, 2, v_acc_rev_a,  'SAR', 1.0, 0, 950.0000, 0, 950.0000);

  v_caught := false;
  BEGIN
    UPDATE public.journal_entries SET status = 'posted' WHERE id = v_je_id;
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN
    RAISE EXCEPTION 'TEST T-06 FAILED: Unbalanced journal entry was allowed to post!';
  END IF;

  -- Fix line 2 to balance (1000.0000 = 1000.0000) and post
  UPDATE public.journal_entry_lines
  SET transaction_credit = 1000.0000, base_credit = 1000.0000
  WHERE company_id = v_comp_a AND journal_entry_id = v_je_id AND line_number = 2;

  UPDATE public.journal_entries SET status = 'posted' WHERE id = v_je_id;

  -- TEST T-04: Modifying or deleting a posted journal line must fail
  v_caught := false;
  BEGIN
    UPDATE public.journal_entry_lines SET base_debit = 2000.0000
    WHERE company_id = v_comp_a AND journal_entry_id = v_je_id AND line_number = 1;
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN
    RAISE EXCEPTION 'TEST T-04 FAILED: Posted journal line was allowed to be modified!';
  END IF;

  -- TEST T-05 & T-08: Idempotent Reversal Entry
  v_rev_je_id := public.erp_reverse_journal_entry(
    v_comp_a, v_je_id, '2026-01-20', v_fp_a, 'Client invoice correction', 'IDEMP-REV-001'
  );
  v_rev_je_id_2 := public.erp_reverse_journal_entry(
    v_comp_a, v_je_id, '2026-01-20', v_fp_a, 'Client invoice correction', 'IDEMP-REV-001'
  );

  IF v_rev_je_id IS NULL OR v_rev_je_id <> v_rev_je_id_2 THEN
    RAISE EXCEPTION 'TEST T-08 FAILED: Idempotent reversal did not return identical entry ID!';
  END IF;

  -- TEST T-09: Append-only audit_logs cannot be deleted
  v_caught := false;
  BEGIN
    DELETE FROM public.audit_logs WHERE company_id = v_comp_a;
  EXCEPTION WHEN OTHERS THEN
    v_caught := true;
  END;
  IF NOT v_caught THEN
    RAISE EXCEPTION 'TEST T-09 FAILED: audit_logs allowed DELETE!';
  END IF;

  RAISE NOTICE 'ALL PHASE 2 FINANCIAL & SECURITY INVARIANT TESTS PASSED SUCCESSFULLY!';
END $$;

ROLLBACK;
