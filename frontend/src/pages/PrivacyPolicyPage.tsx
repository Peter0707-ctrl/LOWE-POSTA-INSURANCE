import React from 'react'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  onBack?: () => void
  onOpenTerms?: () => void
}

interface Clause {
  titleEn: string
  titleSw: string
  bodyEn: string[]
  bodySw: string[]
}

const PRIVACY_CLAUSES: Clause[] = [
  {
    titleEn: '1. Data Controller & Legal Scope',
    titleSw: '1. Mdhibiti wa Data na Wigo wa Kisheria',
    bodyEn: [
      'This Privacy Policy governs personal information collected, processed, stored, and protected by LÖWE Insurance Agency ("LÖWE") in connection with parcel, letter, and cargo transit insurance services delivered in partnership with Tanzania Posts Corporation ("POSTA").',
      'Processing is conducted in accordance with the Tanzania Personal Data Protection Act, 2022 (PDPA), applicable guidelines of the Tanzania Insurance Regulatory Authority (TIRA), and the Electronic Transactions Act, 2015. By using any LÖWE website, counter service, e-Service link, or payment option, you acknowledge and accept this Privacy Policy.',
    ],
    bodySw: [
      'Sera hii ya Faragha inasimamia taarifa binafsi zinazokusanywa, kuchakatwa, kuhifadhiwa na kulindwa na LÖWE Insurance Agency ("LÖWE") kuhusiana na huduma za bima ya vifurushi, barua na mizigo zinazotolewa kwa ushirikiano na Shirika la Posta Tanzania ("POSTA").',
      'Uchakataji wa data unafanywa kwa kuzingatia Sheria ya Ulinzi wa Taarifa Binafsi ya Tanzania ya mwaka 2022 (PDPA), miongozo ya Mamlaka ya Usimamizi wa Bima Tanzania (TIRA), na Sheria ya Miamala ya Kielektroniki ya mwaka 2015. Kwa kutumia tovuti, kaunta, e-Service, au malipo ya LÖWE, unakubali Sera hii ya Faragha.',
    ],
  },
  {
    titleEn: '2. Personal Data We Collect',
    titleSw: '2. Taarifa Binafsi Tunazokusanya',
    bodyEn: [
      'To issue cover, verify custody, process payments, and assess claims fairly, LÖWE may collect: (a) Sender and Receiver full names, phone numbers, email addresses, and branch locations; (b) government-issued identification details and handover confirmations where required at counter release; (c) shipment descriptions, declared values, tracking references, and policy numbers; (d) dispatch, handover, and claim photographic evidence; (e) payment references and reconciliation records (LÖWE does NOT store your mobile money PIN); and (f) essential access and security records (timestamps, device context, and activity logs) required to prevent fraud and unauthorized access.',
      'Providing accurate and complete information is a condition of insurance cover. Refusal or falsification of mandatory data may prevent issuance of cover or invalidate claims.',
    ],
    bodySw: [
      'Ili kutoa bima, kuhakiki mzigo, kuchakata malipo na kutathmini madai, LÖWE inaweza kukusanya: (a) majina kamili, namba za simu, barua pepe na matawi ya Mtumaji na Mpokeaji; (b) taarifa za kitambulisho na uthibitisho wa kupokea kaunta inapohitajika; (c) maelezo ya mzigo, thamani iliyotangazwa, namba ya ufuatiliaji na namba ya cheti; (d) picha za ushahidi za dispatch, makabidhiano na madai; (e) kumbukumbu za malipo (LÖWE HAIHIFADHI namba yako ya siri/PIN); na (f) kumbukumbu za usalama za msingi za kuzuia udanganyifu.',
      'Kutoa taarifa sahihi na kamili ni sharti la kupata bima. Kukataa au kutoa taarifa za uongo kunaweza kuzuia utoaji wa bima au kubatilisha madai.',
    ],
  },
  {
    titleEn: '3. Lawful Basis & Purposes of Processing',
    titleSw: '3. Misingi ya Kisheria na Madhumuni ya Matumizi',
    bodyEn: [
      'LÖWE processes personal data under the following lawful bases: (a) performance of your transit insurance contract and delivery of certificates, SMS handover links, and e-Service verification; (b) compliance with statutory obligations (TIRA, tax, accounting, anti-money laundering, and regulatory reporting); (c) legitimate interests of LÖWE and POSTA in preventing fraud, split-shipment abuse, unauthorized claims, and security threats; and (d) explicit consent where required by law.',
      'We may also produce anonymized, aggregated portfolio statistics for service improvement and risk modeling. Such statistics cannot identify any individual.',
    ],
    bodySw: [
      'LÖWE inachakata taarifa binafsi kwa misingi hii ya kisheria: (a) kutekeleza mkataba wa bima, kutoa vyeti, kutuma SMS za e-Service na kuhakiki mizigo; (b) kutimiza wajibu wa kisheria (TIRA, kodi, uhasibu na udhibiti); (c) maslahi halali ya LÖWE na POSTA katika kuzuia udanganyifu, madai hewa na vitisho vya kiusalama; na (d) ridhaa pale sheria inapohitaji.',
      'Tunaweza pia kuandaa takwimu za jumla zisizotambulisha mtu binafsi kwa ajili ya kuboresha huduma na tathmini ya hatari.',
    ],
  },
  {
    titleEn: '4. Controlled Sharing with Authorized Parties',
    titleSw: '4. Ushirikishaji wa Data kwa Mashirika Yanayoruhusiwa',
    bodyEn: [
      'LÖWE does NOT sell, rent, or trade personal data. Information is shared strictly on a need-to-know basis with: (a) POSTA branches for dispatch, tracking, and counter handover verification; (b) authorized payment service providers strictly to initiate and confirm premiums; (c) authorized messaging partners solely to deliver verification links and policy alerts; (d) professional auditors, legal advisers, and reinsurers bound by confidentiality; and (e) TIRA, law enforcement, courts, or competent authorities where required by Tanzanian law or to investigate suspected fraud or cybercrime.',
    ],
    bodySw: [
      'LÖWE HAIUZI wala kukodisha taarifa binafsi. Taarifa hushirikishwa kwa uangalifu na wale tu wanaohitaji kwa kazi halali: (a) matawi ya POSTA kwa usajili, ufuatiliaji na makabidhiano; (b) watoa huduma wa malipo walioidhinishwa kwa uthibitisho wa malipo pekee; (c) watoa huduma wa ujumbe kwa kutuma viungo vya uthibitisho na taarifa za sera; (d) wakaguzi, washauri wa kisheria na reinsurers waliofungwa na usiri; na (e) TIRA, vyombo vya sheria au mahakama pale sheria ya Tanzania inapohitaji.',
    ],
  },
  {
    titleEn: '5. Data Retention & Evidentiary Protection',
    titleSw: '5. Muda wa Kuhifadhi Data na Ulinzi wa Ushahidi',
    bodyEn: [
      'Personal data, signed handover confirmations, photographic evidence, payment records, and audit trails are retained for as long as necessary to fulfill the insurance contract and satisfy statutory insurance, tax, anti-fraud, and dispute-limitation periods (normally at least seven (7) years from policy expiry or claim closure, and longer where a claim, dispute, or legal investigation remains active).',
      'LÖWE retains immutable audit records to protect both customers and the agency against fraudulent or backdated disputes. Upon expiry of all legal retention requirements, data is securely archived, anonymized, or deleted.',
    ],
    bodySw: [
      'Taarifa binafsi, uthibitisho wa kupokea mzigo, picha za ushahidi, kumbukumbu za malipo na kumbukumbu za ukaguzi huhifadhiwa kwa muda unaohitajika kutekeleza mkataba na kukidhi sheria za bima, kodi na utatuzi wa migogoro (kwa kawaida si chini ya miaka saba (7) baada ya sera kuisha au dai kufungwa, na muda mrefu zaidi kama kuna mgogoro au uchunguzi unaoendelea).',
      'Baada ya muda wote wa kisheria kumalizika, taarifa huhifadhiwa kwa usalama bila utambulisho au hufutwa.',
    ],
  },
  {
    titleEn: '6. Security & Safeguards',
    titleSw: '6. Ulinzi na Usalama wa Taarifa',
    bodyEn: [
      'LÖWE applies industry-standard administrative, physical, and technical safeguards designed to protect personal information against unauthorized access, loss, alteration, or disclosure — including encrypted connections, strict role-based access controls, automatic inactivity sign-out, audit logging, and segregated payment verification.',
      'No digital transmission over public networks can be guaranteed 100% immune from risk. Customers are responsible for keeping SMS verification codes, tracking links, and account passwords confidential. LÖWE is not liable for unauthorized actions resulting from a customer sharing their OTP code, link, or credentials.',
    ],
    bodySw: [
      'LÖWE inatumia hatua za kiusalama za kiwango cha juu za kiutawala na kiteknolojia kulinda taarifa binafsi dhidi ya ufikiaji usioidhinishwa, upotevu, au mabadiliko — ikiwemo mawasiliano yaliyosimbwa (encrypted), udhibiti wa ruhusa kwa majukumu, kufunga session moja kwa moja isipotumika, na kumbukumbu za ukaguzi.',
      'Mteja anawajibika kutunza siri ya msimbo wake wa SMS, kiungo cha uthibitisho na nywila yake. LÖWE haiwajibiki kwa madhara yatakayotokana na mteja kushirikisha msimbo wa OTP au taarifa za kuingia kwa mtu mwingine.',
    ],
  },
  {
    titleEn: '7. Your Rights & Statutory Exemptions',
    titleSw: '7. Haki Zako na Mipaka ya Kisheria',
    bodyEn: [
      'Subject to the PDPA 2022 and identity verification, you may request: (a) confirmation and access to personal data LÖWE holds about you; (b) correction of inaccurate or incomplete details; (c) restriction or objection to non-essential processing; or (d) deletion where no lawful retention basis remains.',
      'IMPORTANT: In accordance with Tanzanian law, LÖWE may decline or defer deletion, alteration, or restriction requests where records must be preserved for active insurance cover, claims assessment, fraud prevention, TIRA supervision, tax compliance, audit obligations, or legal defense.',
    ],
    bodySw: [
      'Kwa kuzingatia PDPA 2022 na uthibitisho wa utambulisho, unaweza kuomba: (a) kuona taarifa zako zinazohifadhiwa na LÖWE; (b) kurekebisha taarifa zisizo sahihi; (c) kuzuia matumizi yasiyo ya lazima; au (d) kufutwa kwa data pale hakuna sababu ya kisheria ya kuihifadhi.',
      'MUHIMU: Kwa mujibu wa sheria ya Tanzania, LÖWE inaweza kukataa au kuahirisha ombi la kufuta au kubadilisha data pale kumbukumbu zinapohitajika kwa bima hai, tathmini ya madai, kuzuia udanganyifu, usimamizi wa TIRA, kodi, ukaguzi, au utetezi wa kisheria.',
    ],
  },
  {
    titleEn: '8. Policy Updates, Jurisdiction & Contact',
    titleSw: '8. Mabadiliko ya Sera, Sheria na Mawasiliano',
    bodyEn: [
      'LÖWE reserves the right to update this Privacy Policy from time to time to reflect regulatory, operational, or legal requirements. Updated versions take effect upon publication on this website.',
      'Any privacy inquiry or formal rights request must be submitted in writing to LÖWE Insurance Agency, Dar es Salaam, United Republic of Tanzania. Unresolved matters shall be handled in accordance with Tanzanian law and competent regulatory authorities.',
    ],
    bodySw: [
      'LÖWE ina haki ya kusasisha Sera hii ya Faragha wakati wowote ili kuendana na matakwa ya kisheria, kiudhibiti, au kiuendeshaji. Toleo jipya linaanza kutumika mara tu linapochapishwa kwenye tovuti hii.',
      'Maswali au maombi rasmi ya haki za data yatumwe kwa maandishi kwenda LÖWE Insurance Agency, Dar es Salaam, Jamhuri ya Muungano wa Tanzania. Masuala yasiyotatuliwa yatashughulikiwa kwa mujibu wa sheria za Tanzania na mamlaka husika.',
    ],
  },
]

const WATERMARK_ROWS = [
  { main: 'LÖWE INSURANCE', sub: 'LÖWE INSURANCE AGENCY • OFFICIAL PRIVACY POLICY' },
  { main: 'LÖWE INSURANCE', sub: 'TANZANIA PDPA 2022 • TIRA REGULATED TRANSIT COVER' },
  { main: 'LÖWE INSURANCE', sub: 'LÖWE × POSTA TANZANIA • DATA GOVERNANCE' },
  { main: 'LÖWE INSURANCE', sub: 'PROTECTED TRANSIT COVER • WWW.LOWEINSURANCE.CO.TZ' },
  { main: 'LÖWE INSURANCE', sub: 'LÖWE INSURANCE AGENCY • OFFICIAL GOVERNANCE' },
]

export const PrivacyPolicyPage: React.FC<Props> = ({ lang, onBack, onOpenTerms }) => {
  const isSw = lang === 'sw'

  return (
    <div className="legal-doc-shell">
      <div className="legal-doc-actionbar no-print">
        {onBack ? (
          <button type="button" className="legal-back-link" onClick={onBack}>
            <span>&larr;</span>
            <span>{isSw ? 'Rudi kwenye Tovuti' : 'Back to Website'}</span>
          </button>
        ) : (
          <span />
        )}
        <div className="legal-action-btns">
          {onOpenTerms && (
            <button type="button" className="legal-pill-outline" onClick={onOpenTerms}>
              {isSw ? 'Vigezo na Masharti' : 'Terms & Conditions'}
            </button>
          )}
          <button type="button" className="legal-pill-primary" onClick={() => window.print()}>
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
            </svg>
            <span>{isSw ? 'Pakua PDF' : 'Download PDF'}</span>
          </button>
          <button type="button" className="legal-pill-outline" onClick={() => window.print()}>
            {isSw ? 'Chapisha' : 'Print'}
          </button>
        </div>
      </div>

      <article className="legal-sheet">
        <div className="legal-sheet-wm-layer" aria-hidden="true">
          {WATERMARK_ROWS.map((wm, i) => (
            <div key={i} className="legal-sheet-wm-text">
              {wm.main}
              <span className="legal-sheet-wm-sub">{wm.sub}</span>
            </div>
          ))}
        </div>

        <div className="legal-sheet-content">
          <header className="legal-sheet-header">
            <div className="legal-sheet-title-block">
              <div className="legal-sheet-eyebrow-row">
                <img src="/lowe-mark.png" alt="LÖWE Insurance Agency" className="legal-sheet-mark" />
                <span className="legal-sheet-eyebrow">
                  {isSw
                    ? 'WARAKA RASMI WA ULINZI WA DATA NA FARAGHA'
                    : 'OFFICIAL DATA PROTECTION & PRIVACY GOVERNANCE'}
                </span>
              </div>
              <h1 className="legal-sheet-h1">
                {isSw ? 'SERA YA FARAGHA (PRIVACY POLICY)' : 'LÖWE PRIVACY POLICY'}
              </h1>
              <p className="legal-sheet-tagline">
                {isSw
                  ? '"Ulinzi salama wa vifurushi, barua na mizigo kwa ushirikiano na POSTA Tanzania."'
                  : '"Trusted transit protection for parcels, letters, and cargo with POSTA Tanzania."'}
              </p>
            </div>

            <div className="legal-sheet-contact-block">
              <div className="legal-sheet-org">LÖWE Insurance Agency</div>
              <div>
                {isSw ? 'Toleo:' : 'Document Ref:'} <strong>LOWE-PP-v1.0</strong>
              </div>
              <div>
                {isSw ? 'Sheria:' : 'Compliance:'} Tanzania PDPA 2022 · TIRA
              </div>
              <div>Web: www.loweinsurance.co.tz</div>
            </div>
          </header>

          <div className="legal-sheet-sections">
            {PRIVACY_CLAUSES.map((clause, idx) => (
              <section key={idx} className="legal-sheet-section">
                <h2 className="legal-sheet-h2">{isSw ? clause.titleSw : clause.titleEn}</h2>
                {(isSw ? clause.bodySw : clause.bodyEn).map((para, pIdx) => (
                  <p key={pIdx} className="legal-sheet-p">
                    {para}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <footer className="legal-sheet-footer">
            <div>
              <div className="legal-sheet-footer-title">LÖWE Insurance Agency — Regulatory &amp; Privacy Desk</div>
              <div>Dar es Salaam, United Republic of Tanzania</div>
              <div>Official Partnership: LÖWE × Tanzania Posts Corporation (POSTA)</div>
            </div>
            <div className="legal-sheet-footer-right">
              <div style={{ fontWeight: 700, color: '#102A43' }}>
                {isSw ? 'Kumbukumbu ya Sera' : 'Official Governance Portal'}
              </div>
              <div style={{ color: '#183B56', fontWeight: 600 }}>https://loweinsurance.co.tz</div>
              <div style={{ fontStyle: 'italic', color: '#627D98' }}>
                {isSw
                  ? 'Kwa kutumia huduma zetu, unathibitisha umesoma na kukubali Sera hii.'
                  : 'By continuing to use our services, you accept this Privacy Policy.'}
              </div>
            </div>
          </footer>
        </div>
      </article>
    </div>
  )
}
