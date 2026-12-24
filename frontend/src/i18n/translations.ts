export type Lang = 'en' | 'sw'

export const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    brand_sub: 'Parcel & Cargo Insurance Management System',
    posta_portal: 'POSTA Courier Portal',
    lowe_portal: 'LÖWE Underwriting Portal',
    verify_portal: 'Verify Policy',
    sign_out: 'Sign Out',
    sign_in: 'Sign In',
    demo_switch: 'Quick Role Switch (Pitch Mode)',
    demo_banner:
      'Configurable Platform (TIRA Regulated): Illustrative rates are loaded as defaults until official TIRA-compliant tariffs and live POSTA API credentials are activated via Maker-Checker.',
    posta_subtitle: 'Local & international parcel and cargo insurance distribution',
    lowe_subtitle: 'Delegated underwriting, payment reconciliation, certificates, claims & governance',

    // KPIs
    kpi_registered: 'Shipments Registered',
    kpi_awaiting: 'Pending / Referred',
    kpi_issued: 'Approved / Issued',
    kpi_declared: 'Declared Value (TZS)',
    kpi_quoted_prem: 'Quoted Premium (TZS)',
    kpi_reconciled_prem: 'Reconciled Premium (TZS)',
    kpi_active_policies: 'Active Certificates',
    kpi_claims_open: 'Claims Notices',

    // POSTA Form
    register_title: 'Register Shipment & Request Cover',
    tracking_id: 'POSTA Tracking Number *',
    shipment_type: 'Shipment Type *',
    territory: 'Territory *',
    product_code: 'Product Code (Auto / Override)',
    commodity: 'Commodity Category *',
    sender_name: 'Sender Name *',
    sender_phone: 'Sender Phone',
    sender_email: 'Sender Email',
    receiver_name: 'Receiver Name *',
    receiver_phone: 'Receiver Phone',
    receiver_email: 'Receiver Email',
    origin: 'Origin *',
    destination: 'Destination *',
    weight: 'Weight (kg)',
    declared_value: 'Declared Value (TZS) *',
    packaging_notes: 'Packaging & Handling Notes',
    goods_desc: 'Goods Description',
    consent_label: 'Customer data-processing notice & consent confirmed',
    calc_submit: 'Calculate Premium & Submit to LÖWE',
    clear_form: 'Clear Form',
    live_quote: 'Live Indicative Quote',
    tariff_guide: 'Active Tariff Guide',
    track_title: 'Track Shipment / Verify Status',
    check_status: 'Check Status',
    requests_title: 'Shipment Insurance Requests',
    posta_claims_title: 'Notify Loss / Damage Claim',
    submit_claim: 'Register Claim Notice',

    // LÖWE Tabs
    tab_underwriting: 'Underwriting Queue',
    tab_payments: 'Payments & Certificates',
    tab_claims: 'Claims Register',
    tab_admin: 'Tariffs & Governance',
    tab_audit: 'Audit Log & Reports',

    // Underwriting
    queue_title: 'Underwriting Work Queue',
    selected_title: 'Submission Review & Delegated Decision',
    select_prompt: 'Select a shipment from the queue to inspect risk class, authority limits, and record a decision.',
    reason_code: 'Decision Reason Code *',
    reason_notes: 'Underwriting Notes',
    btn_approve: 'Approve Risk',
    btn_refer: 'Refer to Senior UW',
    btn_decline: 'Decline',
    review_btn: 'Review',

    // Payments & Policies
    record_payment: 'Record Premium Payment',
    reconcile_btn: 'Reconcile Payment',
    issue_cert_btn: 'Issue Active Certificate',
    view_cert_btn: 'View Certificate',
    download_pdf: 'Download PDF',
    verify_title: 'Public Policy Certificate Verification',
    verify_desc: 'Verify whether a LÖWE insurance certificate is active without exposing unnecessary personal data.',
    verify_btn: 'Verify Policy Number',

    // Admin / Governance
    active_tariff: 'Active Tariff Configuration',
    authority_matrix: 'Delegated Underwriting Authority Matrix',
    mc_queue: 'Maker-Checker Approval Queue',
    propose_tariff: 'Propose New Tariff Version (Maker)',
    propose_authority: 'Propose Authority Update (Maker)',
    approve_mc: 'Approve Change',
    reject_mc: 'Reject',

    // Audit & Reports
    audit_title: 'Immutable Audit Trail',
    report_title: 'Management Summary & Reconciliation',
    export_csv: 'Export Shipment Register (CSV)',
    print_view: 'Print Current View',

    // Login
    login_title: 'Sign in to LÖWE',
    login_sub: 'Role-based access for POSTA Branches and LÖWE Underwriting Teams',
    username: 'Username or Email',
    password: 'Password',
    mfa_code: 'MFA 6-Digit Code (if enabled)',
    demo_personas_title: 'Instant Demo Role Access (Pitch Mode)',
    demo_personas_sub: 'Click any role below to test end-to-end separation of duties. Password for manual login: Password123!',

    // Account Settings & Salutations
    account_settings: 'Account Settings',
    profile_photo: 'Profile Picture',
    upload_photo: 'Upload Photo',
    remove_photo: 'Remove',
    profile_details: 'Profile Information',
    full_name: 'Full Name',
    email: 'Email Address',
    branch: 'Branch / Department',
    save_profile: 'Save Changes',
    change_password: 'Change Password',
    current_password: 'Current Password',
    new_password: 'New Password',
    confirm_password: 'Confirm New Password',
    update_password: 'Update Password',
    mfa_security: 'Two-Factor Authentication (MFA)',
    salutation_morning: 'Good morning',
    salutation_afternoon: 'Good afternoon',
    salutation_evening: 'Good evening',
    salutation_night: 'Good night',
    users_posta: 'POSTA Staff',
    users_lowe: 'LÖWE Staff',
    users_all: 'Users & Roles',
  },
  sw: {
    brand_sub: 'Mfumo wa Usimamizi wa Bima ya Vifurushi na Mizigo',
    posta_portal: 'Tovuti ya POSTA Courier',
    lowe_portal: 'Tovuti ya LÖWE Underwriting',
    verify_portal: 'Hakiki Cheti',
    sign_out: 'Ondoka',
    sign_in: 'Ingia',
    demo_switch: 'Badili Jukumu Haraka (Demo)',
    demo_banner:
      'Mfumo Unaoweza Kusanidiwa (Chini ya TIRA): Viwango vya mfano vimewekwa kwa sasa hadi viwango rasmi chini ya miongozo ya TIRA na API za POSTA vitakapowashwa kupitia Maker-Checker.',
    posta_subtitle: 'Usajili na usambazaji wa bima ya vifurushi na mizigo ya ndani na kimataifa',
    lowe_subtitle: 'Tathmini ya hatari (Underwriting), uhakiki wa malipo, vyeti, madai na ukaguzi',

    // KPIs
    kpi_registered: 'Mizigo Iliyosajiliwa',
    kpi_awaiting: 'Inasubiri / Imehamishwa',
    kpi_issued: 'Imeidhinishwa / Cheti',
    kpi_declared: 'Thamani ya Mizigo (TZS)',
    kpi_quoted_prem: 'Malipo ya Nukuu (TZS)',
    kpi_reconciled_prem: 'Malipo Yaliyohakikiwa (TZS)',
    kpi_active_policies: 'Vyeti Vilivyo Hai',
    kpi_claims_open: 'Taarifa za Madai',

    // POSTA Form
    register_title: 'Sajili Mzigo & Omba Bima',
    tracking_id: 'Namba ya Ufuatiliaji POSTA *',
    shipment_type: 'Aina ya Mzigo *',
    territory: 'Eneo la Safari *',
    product_code: 'Msimbo wa Bidhaa (Otomatiki)',
    commodity: 'Kundi la Bidhaa *',
    sender_name: 'Jina la Mtumaji *',
    sender_phone: 'Simu ya Mtumaji',
    sender_email: 'Barua Pepe ya Mtumaji',
    receiver_name: 'Jina la Mpokeaji *',
    receiver_phone: 'Simu ya Mpokeaji',
    receiver_email: 'Barua Pepe ya Mpokeaji',
    origin: 'Mahali Pa Kutoka *',
    destination: 'Mahali Pa Kwenda *',
    weight: 'Uzito (kg)',
    declared_value: 'Thamani Iliyotajwa (TZS) *',
    packaging_notes: 'Maelezo ya Ufungashaji',
    goods_desc: 'Maelezo ya Bidhaa',
    consent_label: 'Idhini ya mteja ya usindikaji wa taarifa imethibitishwa',
    calc_submit: 'Kokotoa Malipo & Tuma LÖWE',
    clear_form: 'Futa Fomu',
    live_quote: 'Makadirio ya Malipo Moja kwa Moja',
    tariff_guide: 'Mwongozo wa Viwango Vilivyo Hai',
    track_title: 'Fuatilia Mzigo / Hakiki Hali',
    check_status: 'Angalia Hali',
    requests_title: 'Maombi ya Bima ya Mizigo',
    posta_claims_title: 'Ripoti Dai la Upotevu / Uharibifu',
    submit_claim: 'Sajili Taarifa ya Dai',

    // LÖWE Tabs
    tab_underwriting: 'Foleni ya Underwriting',
    tab_payments: 'Malipo & Vyeti',
    tab_claims: 'Daftari la Madai',
    tab_admin: 'Tariffs & Utawala',
    tab_audit: 'Ukaguzi & Ripoti',

    // Underwriting
    queue_title: 'Foleni ya Kazi za Underwriting',
    selected_title: 'Ukaguzi wa Ombi & Uamuzi wa Mamlaka',
    select_prompt: 'Chagua ombi kutoka kwenye foleni ili kukagua daraja la hatari, mipaka ya mamlaka na kurekodi uamuzi.',
    reason_code: 'Msimbo wa Sababu ya Uamuzi *',
    reason_notes: 'Maelezo ya Underwriter',
    btn_approve: 'Idhinisha Hatari',
    btn_refer: 'Hamisha kwa Mkuu (Refer)',
    btn_decline: 'Kataa',
    review_btn: 'Kagua',

    // Payments & Policies
    record_payment: 'Rekodi Malipo ya Bima',
    reconcile_btn: 'Hakiki Malipo (Reconcile)',
    issue_cert_btn: 'Toa Cheti Hai (Issue)',
    view_cert_btn: 'Tazama Cheti',
    download_pdf: 'Pakua PDF',
    verify_title: 'Uhakiki wa Cheti cha Bima kwa Umma',
    verify_desc: 'Hakiki kama cheti cha bima cha LÖWE kiko hai bila kufichua taarifa binafsi zisizo za lazima.',
    verify_btn: 'Hakiki Namba ya Sera',

    // Admin / Governance
    active_tariff: 'Usanidi wa Tariff Iliyo Hai',
    authority_matrix: 'Jedwali la Mipaka ya Mamlaka (DUA)',
    mc_queue: 'Foleni ya Uidhinishaji (Maker-Checker)',
    propose_tariff: 'Pendekeza Tariff Mpya (Maker)',
    propose_authority: 'Pendekeza Mabadiliko ya Mamlaka',
    approve_mc: 'Idhinisha Badiliko',
    reject_mc: 'Kataa',

    // Audit & Reports
    audit_title: 'Kumbukumbu za Ukaguzi (Immutable Audit)',
    report_title: 'Muhtasari wa Usimamizi & Ulinganifu',
    export_csv: 'Pakua Daftari la Mizigo (CSV)',
    print_view: 'Chapisha Ukurasa',

    // Login
    login_title: 'Ingia kwenye LÖWE',
    login_sub: 'Ufikiaji wa majukumu kwa matawi ya POSTA na timu ya LÖWE Underwriting',
    username: 'Jina la Mtumiaji au Barua Pepe',
    password: 'Nenosiri',
    mfa_code: 'Msimbo wa MFA (tarakimu 6, kama umewashwa)',
    demo_personas_title: 'Ufikiaji wa Haraka wa Majukumu (Pitch Mode)',
    demo_personas_sub: 'Bofya jukumu lolote hapa chini kupima mgawanyo wa majukumu. Nenosiri la kawaida: Password123!',

    // Account Settings & Salutations
    account_settings: 'Mipangilio ya Akaunti',
    profile_photo: 'Picha ya Wasifu',
    upload_photo: 'Pakia Picha',
    remove_photo: 'Ondoa',
    profile_details: 'Taarifa za Akaunti',
    full_name: 'Jina Kamili',
    email: 'Barua Pepe',
    branch: 'Tawi / Idara',
    save_profile: 'Hifadhi Mabadiliko',
    change_password: 'Badili Nenosiri',
    current_password: 'Nenosiri la Sasa',
    new_password: 'Nenosiri Jipya',
    confirm_password: 'Thibitisha Nenosiri Jipya',
    update_password: 'Sasisha Nenosiri',
    mfa_security: 'Uthibitishaji wa Hatua Mbili (MFA)',
    salutation_morning: 'Habari za asubuhi',
    salutation_afternoon: 'Habari za mchana',
    salutation_evening: 'Habari za jioni',
    salutation_night: 'Usiku mwema',
    users_posta: 'Watumishi wa POSTA',
    users_lowe: 'Watumishi wa LÖWE',
    users_all: 'Watumiaji & Majukumu',
  },
}

export function getTimeSalutation(lang: Lang, fullName?: string): string {
  const hour = new Date().getHours()
  let key = 'salutation_evening'
  if (hour >= 5 && hour < 12) key = 'salutation_morning'
  else if (hour >= 12 && hour < 17) key = 'salutation_afternoon'
  else if (hour >= 17 && hour < 22) key = 'salutation_evening'
  else key = 'salutation_night'

  const firstName = (fullName || '').trim().split(/\s+/)[0] || ''
  const greeting = t(lang, key)
  return firstName ? `${greeting}, ${firstName}` : greeting
}

export function t(lang: Lang, key: string): string {
  return TRANSLATIONS[lang][key] || TRANSLATIONS.en[key] || key
}
