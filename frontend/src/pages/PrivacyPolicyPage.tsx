import React from 'react'
import { ShieldIcon } from '../components/Icons'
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
      'LÖWE does NOT sell, rent, or trade personal data. Information is shared strictly on a need-to-know basis with: (a) POSTA branches for dispatch, tracking, and counter handover verification; (b) authorized payment service providers (including AzamPay and mobile money networks) strictly to initiate, confirm, and reconcile premiums; (c) SMS/messaging partners solely to deliver handover codes, verification links, and policy alerts; (d) professional auditors, legal advisers, and reinsurers bound by confidentiality; and (e) TIRA, law enforcement, courts, or competent authorities where required by Tanzanian law or to investigate suspected fraud or cybercrime.',
    ],
    bodySw: [
      'LÖWE HAIUZI wala kukodisha taarifa binafsi. Taarifa hushirikishwa kwa uangalifu na wale tu wanaohitaji kwa kazi halali: (a) matawi ya POSTA kwa usajili, ufuatiliaji na makabidhiano; (b) watoa huduma wa malipo walioidhinishwa (ikiwemo AzamPay na mitandao ya simu) kwa uthibitisho wa malipo pekee; (c) watoa huduma wa SMS kwa kutuma misimbo na viungo vya uthibitisho; (d) wakaguzi, washauri wa kisheria na reinsurers waliofungwa na usiri; na (e) TIRA, vyombo vya sheria au mahakama pale sheria ya Tanzania inapohitaji.',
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

export const PrivacyPolicyPage: React.FC<Props> = ({ lang, onBack, onOpenTerms }) => {
  const isSw = lang === 'sw'

  return (
    <div className="auth-shell" style={{ alignItems: 'flex-start' }}>
      <div className="card legal-doc-card">
        <div className="legal-doc-watermark-layer" aria-hidden="true">
          <img src="/lowe-mark.png" alt="" className="legal-wm-img legal-wm-top" />
          <img src="/lowe-mark.png" alt="" className="legal-wm-img legal-wm-center" />
          <img src="/lowe-mark.png" alt="" className="legal-wm-img legal-wm-bottom" />
        </div>

        <div className="legal-doc-content">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src="/lowe-mark.png"
                alt="LÖWE Insurance Agency"
                style={{ width: 28, height: 28, objectFit: 'contain' }}
              />
              <div>
                <h2 style={{ marginBottom: 2 }}>
                  {isSw ? 'Sera ya Faragha (Privacy Policy)' : 'Privacy Policy'}
                </h2>
                <div className="legal-doc-meta">
                  {isSw
                    ? 'Toleo: LOWE-PP-v1.0 · PDPA 2022 · LÖWE Insurance Agency × POSTA Tanzania'
                    : 'Version: LOWE-PP-v1.0 · Tanzania PDPA 2022 · LÖWE Insurance Agency × POSTA Tanzania'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {onOpenTerms && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenTerms}>
                  <ShieldIcon size={13} /> {isSw ? 'Vigezo na Masharti' : 'Terms & Conditions'}
                </button>
              )}
              {onBack && (
                <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
                  {isSw ? '← Rudi' : '← Back'}
                </button>
              )}
            </div>
          </div>

          <div className="legal-doc-clauses">
            {PRIVACY_CLAUSES.map((clause, idx) => (
              <section key={idx} className="legal-clause-box">
                <h3>{isSw ? clause.titleSw : clause.titleEn}</h3>
                {(isSw ? clause.bodySw : clause.bodyEn).map((para, pIdx) => (
                  <p key={pIdx} style={{ marginTop: pIdx === 0 ? 0 : 8 }}>
                    {para}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <p className="smallprint legal-doc-footer-note">
            {isSw
              ? '© LÖWE Insurance Agency · Dar es Salaam, Tanzania · Kwa kutumia huduma zetu, unathibitisha umesoma na kukubaliana na Sera hii ya Faragha.'
              : '© LÖWE Insurance Agency · Dar es Salaam, Tanzania · By continuing to use our services, you confirm that you have read and agreed to this Privacy Policy.'}
          </p>
        </div>
      </div>
    </div>
  )
}
