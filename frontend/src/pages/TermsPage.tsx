import React from 'react'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  onBack?: () => void
  onOpenPrivacy?: () => void
}

interface Clause {
  titleEn: string
  titleSw: string
  bodyEn: string[]
  bodySw: string[]
}

const CLAUSES: Clause[] = [
  {
    titleEn: '1. Parties, Acceptance & Electronic Binding Effect',
    titleSw: '1. Wahusika, Ridhaa na Nguvu ya Kisheria ya Kielektroniki',
    bodyEn: [
      'By registering any parcel, cargo, or letter ("Shipment") for protection through LÖWE, ticking any acceptance box, completing payment through any approved payment channel, or using our customer portal or handover confirmation link, the Sender, Receiver, and Customer unconditionally agree to be bound by these Terms and Conditions.',
      'Coverage is provided and administered by LÖWE Insurance Agency ("LÖWE") in partnership with Tanzania Posts Corporation ("POSTA") under applicable guidelines of the Tanzania Insurance Regulatory Authority (TIRA), the Law of Contract Act (Cap. 345), and the Electronic Transactions Act, 2015. Electronic approvals, OTP codes, timestamps, and digital acknowledgements carry full legally binding force.',
    ],
    bodySw: [
      'Kwa kusajili kifurushi, mzigo, au barua ("Mzigo") kupitia LÖWE, kuweka alama ya ridhaa, kukamilisha malipo kupitia njia yoyote iliyoidhinishwa, au kutumia huduma yetu ya mtandaoni au kiungo cha makabidhiano, Mtumaji, Mpokeaji, na Mteja wanakubali bila masharti kufungwa na Vigezo na Masharti haya.',
      'Bima hii inatolewa na kusimamiwa na LÖWE Insurance Agency ("LÖWE") kwa ushirikiano na Shirika la Posta Tanzania ("POSTA") chini ya miongozo ya TIRA, Sheria ya Mikataba (Cap. 345), na Sheria ya Miamala ya Kielektroniki ya mwaka 2015. Uthibitisho wa kielektroniki, misimbo ya OTP na kumbukumbu za muda vina nguvu kamili ya kisheria.',
    ],
  },
  {
    titleEn: '2. Payments & Confirmation Finality',
    titleSw: '2. Malipo na Uthibitisho wa Mwisho',
    bodyEn: [
      'All premiums paid through approved electronic or counter payment channels constitute valid cover ONLY once formally confirmed as received in LÖWE records. Initiating a payment request, draft message, or unverified receipt does NOT create active insurance cover and confers NO right to claim.',
      'All third-party payment transaction charges, network fees, and statutory levies deducted during payment are strictly non-refundable. LÖWE bears zero liability for payment delays, service interruptions, wrong phone numbers entered by the customer, or duplicate user-initiated deductions.',
      'Where a verified duplicate payment is established solely through confirmed processing error, any approved refund shall be processed after formal review, net of non-recoverable transaction and administrative costs, within 14–30 business days.',
    ],
    bodySw: [
      'Malipo yote ya bima kupitia njia zilizoidhinishwa za kielektroniki au kaunta yanakuwa halali TU baada ya kuthibitishwa rasmi ndani ya kumbukumbu za LÖWE. Kuanzisha ombi la malipo au risiti isiyohakikiwa HAKUUNDI bima hai wala haki ya kudai fidia.',
      'Ada za miamala, makato ya mtandao na tozo za kisheria hazirudishwi. LÖWE haiwajibiki kwa ucheleweshaji wa malipo, kukatika kwa huduma za malipo, makosa ya mteja kuweka namba isiyo sahihi, au makato ya kurudia yaliyosababishwa na mtumiaji.',
      'Pale malipo ya ziada yatakapothibitishwa kwa kosa halisi la muamala, marejesho yoyote yatakayoidhinishwa yatapitia mapitio rasmi na kukatwa gharama za miamala na utawala, ndani ya siku 14–30 za kazi.',
    ],
  },
  {
    titleEn: '3. Protection Fees & Tariff Schedule',
    titleSw: '3. Ada za Ulinzi na Viwango vya Bima',
    bodyEn: [
      'Each registered letter carries the applicable published flat protection fee per item. Multi-item batches are billed strictly according to the declared quantity.',
      'Parcel and cargo premiums follow the active LÖWE tariff schedule based on product class, route, commodity risk, plan selection, and declared value. Confirmed premiums are non-refundable once transit begins or cover attaches. LÖWE reserves the right to revise tariffs, minimums, and loadings prospectively at any time.',
      'Letter protection applies strictly to documented transit loss while in POSTA custody and excludes cash, bearer instruments, negotiable securities, jewelry, personal documents of unverified value, or consequential losses.',
    ],
    bodySw: [
      'Kila barua iliyosajiliwa inatozwa ada rasmi ya ulinzi iliyochapishwa kwa kila kipengee. Mizigo ya idadi nyingi inatozwa kulingana na idadi halisi iliyosajiliwa.',
      'Malipo ya vifurushi na mizigo yanafuata viwango vinavyotumika vya LÖWE kulingana na aina ya bidhaa, safari, hatari, mpango na thamani iliyotangazwa. Malipo yaliyothibitishwa hayarudishwi mara safari inapoanza. LÖWE ina haki ya kurekebisha viwango wakati wowote kwa mizigo ijayo.',
      'Ulinzi wa barua unahusu upotevu uliothibitishwa ukiwa chini ya POSTA pekee na hauhusishi fedha taslimu, hati za thamani zinazoweza kubadilishwa kuwa pesa, vito, au hasara ya kibiashara isiyo ya moja kwa moja.',
    ],
  },
  {
    titleEn: '4. Handover Verification, SMS Claim Link & Final Discharge',
    titleSw: '4. Uthibitisho wa Kupokea, Kiungo cha SMS na Ukomo wa Dhima',
    bodyEn: [
      'Upon handover of any parcel, cargo, or letter at a POSTA counter, the customer is issued a unique, expiring SMS verification and claim link on e-Service (valid for up to 72 hours unless otherwise notified).',
      'Once the Receiver confirms receipt in GOOD condition via the QR/OTP link or POSTA Assisted Handover — OR fails to lodge a documented dispute before expiry of the 72-hour verification window — LÖWE’s liability terminates PERMANENTLY, IRREVOCABLY, AND FINALLY. No subsequent damage, shortage, or tampering claim shall be entertained.',
      'Any dispute of damage, breakage, or short delivery MUST be backed by clear, unaltered photographic evidence captured at the POSTA counter prior to departure and reconciled against origin dispatch photos.',
    ],
    bodySw: [
      'Wakati wa kukabidhiwa kifurushi, mzigo, au barua kaunta ya POSTA, mteja hutumiwa kiungo maalum cha SMS cha e-Service chenye muda maalum (hadi saa 72) ili kuthibitisha kupokea au kuripoti tatizo.',
      'Mara Mpokeaji anapothibitisha kuwa mzigo uko SALAMA kupitia QR/OTP au POSTA Assisted Handover — AU akishindwa kuripoti tatizo kabla ya saa 72 kwisha — dhima ya LÖWE inakwisha KABISA NA KWA UAMUZI WA MWISHO. Hakuna dai la baadaye la uharibifu au upungufu litakalokubaliwa.',
      'Dai lolote la uharibifu, kuvunjika, au upungufu LAZIMA liwe na picha wazi za ushahidi zilizopigwa kaunta ya POSTA kabla ya kuondoka na kulinganishwa na picha za awali za dispatch.',
    ],
  },
  {
    titleEn: '5. Utmost Good Faith, Average Clause & Anti-Fraud Forfeiture',
    titleSw: '5. Ukweli Kamili, Under-Insurance na Kuzuia Udanganyifu',
    bodyEn: [
      'Insurance is governed by utmost good faith (uberrimae fidei). The Sender warrants that all declared values, descriptions, weights, counts, and recipient details are complete and truthful. Any misstatement, concealment, prohibited item, or split-shipment evasion voids cover ab initio and forfeits all premiums paid.',
      'Under-Insurance (Average Clause): Where the declared value is less than the actual market value at dispatch, any payable claim shall be reduced proportionately in the ratio of declared value to actual value.',
      'Suspected fraud, falsified photos, tampered seals, or misuse of verification links may result in immediate claim rejection, policy cancellation, blacklisting, and referral to law enforcement under the Cybercrimes Act, 2015 and applicable Tanzanian laws.',
    ],
    bodySw: [
      'Bima inaongozwa na kanuni ya ukweli kamili (uberrimae fidei). Mtumaji anathibitisha kuwa thamani, maelezo, uzito, idadi na taarifa za mpokeaji ni sahihi. Taarifa za uongo, kuficha bidhaa zilizozuiliwa, au kugawa mzigo kukwepa ukaguzi kunabatilisha bima mara moja na malipo hayarudishwi.',
      'Kipengele cha Under-Insurance (Average Clause): Pale thamani iliyotangazwa itakuwa chini ya thamani halisi ya soko, malipo yoyote ya dai yatapunguzwa kwa uwiano huohuo.',
      'Udanganyifu wowote unaoshukiwa, picha zilizobadilishwa, lakiri iliyochezewa, au matumizi mabaya ya viungo yanaweza kusababisha dai kukataliwa mara moja, sera kufutwa, na suala kupelekwa kwenye vyombo vya sheria chini ya Sheria ya Makosa ya Mtandao ya 2015.',
    ],
  },
  {
    titleEn: '6. Strict Exclusions, Deductibles & Maximum Liability Cap',
    titleSw: '6. Visivyolindwa, Makato (Excess) na Kikomo cha Malipo',
    bodyEn: [
      'LÖWE shall NOT be liable for: (a) cash, bullion, jewelry, antiques, illegal/prohibited goods, hazardous materials, live animals, or unrefrigerated perishables; (b) inadequate packaging, ordinary wear, inherent vice, moisture/humidity spoilage, or internal mechanical/electrical failure; (c) consequential, indirect, delay-related loss of market, or loss of profit; (d) war, riots, strikes, civil unrest, customs seizure, government confiscation, nuclear risk, or Force Majeure.',
      'Every approved claim is subject to the plan deductible/excess (Standard & Comprehensive: 5% of claim, min TZS 25,000; Fragile Shield: 10% of claim, min TZS 50,000). Under NO circumstances shall LÖWE’s liability exceed the verified declared value, actual repair/replacement cost (whichever is lower), or the policy liability limit.',
    ],
    bodySw: [
      'LÖWE HAIWAJIBIKI kwa: (a) fedha taslimu, vito, bidhaa za kale, vitu haramu, hatari, wanyama hai, au vinavyoharibika bila jokofu; (b) ufungashaji dhaifu, uchakavu wa kawaida, kuharibika kiasili, unyevu, au hitilafu ya ndani ya mitambo/umeme; (c) hasara isiyo ya moja kwa moja, kukosa soko, au kukosa faida; (d) vita, ghasia, migomo, kuzuiliwa na forodha au serikali, na Force Majeure.',
      'Kila dai litakaloidhinishwa litakatwa excess husika (Standard/Comprehensive: 5%, min TZS 25,000; Fragile Shield: 10%, min TZS 50,000). Kwa hali yoyote malipo ya LÖWE hayatazidi thamani iliyotangazwa, gharama halisi ya ukarabati/mbadala, au kikomo cha sera.',
    ],
  },
  {
    titleEn: '7. Customer Indemnity, Subrogation & Dispute Resolution',
    titleSw: '7. Fidia ya Mteja, Subrogation na Utatuzi wa Migogoro',
    bodyEn: [
      'Customer Indemnity: The Sender and Customer agree to indemnify and hold harmless LÖWE and POSTA against any loss, fine, legal cost, or third-party claim arising from misdeclared, dangerous, prohibited, or unlawfully shipped goods.',
      'Subrogation: Upon settling any claim, LÖWE assumes full rights of subrogation to recover from any liable third party. Salvage remains the property of LÖWE unless waived in writing.',
      'Severability & Governing Law: If any provision is held invalid, the remaining provisions remain fully enforceable. These Terms are governed by the laws of the United Republic of Tanzania. Any unresolved dispute shall first undergo good-faith negotiation, followed by TIRA dispute mechanisms or arbitration/courts of competent jurisdiction in Dar es Salaam, Tanzania.',
    ],
    bodySw: [
      'Fidia ya Mteja (Indemnity): Mtumaji na Mteja wanakubali kufidia na kuilinda LÖWE na POSTA dhidi ya hasara, faini, gharama za kisheria, au madai ya mtu wa tatu yanayotokana na mizigo iliyotangazwa vibaya, hatari, au haramu.',
      'Subrogation: Baada ya kulipa dai, LÖWE inapata haki kamili ya kufuatilia fidia dhidi ya upande mwingine unaohusika. Mabaki ya bidhaa (salvage) yanabaki mali ya LÖWE.',
      'Sheria Inayotumika & Migogoro: Kama kifungu kimoja kitabatilishwa, vingine vyote vinabaki na nguvu kamili. Masharti haya yanaongozwa na sheria za Jamhuri ya Muungano wa Tanzania. Migogoro itatatuliwa kwa majadiliano kwanza, kisha TIRA au mahakama zenye mamlaka jijini Dar es Salaam.',
    ],
  },
]

const WATERMARK_ROWS = [
  { main: 'LÖWE INSURANCE', sub: 'LÖWE INSURANCE AGENCY • OFFICIAL TERMS OF COVER' },
  { main: 'LÖWE INSURANCE', sub: 'PARCEL, LETTER & CARGO TRANSIT PROTECTION' },
  { main: 'LÖWE INSURANCE', sub: 'LÖWE × POSTA TANZANIA • TIRA REGULATED' },
  { main: 'LÖWE INSURANCE', sub: 'OFFICIAL POLICY CONDITIONS • WWW.LOWEINSURANCE.CO.TZ' },
  { main: 'LÖWE INSURANCE', sub: 'LÖWE INSURANCE AGENCY • DAR ES SALAAM' },
]

export const TermsPage: React.FC<Props> = ({ lang, onBack, onOpenPrivacy }) => {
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
          {onOpenPrivacy && (
            <button type="button" className="legal-pill-outline" onClick={onOpenPrivacy}>
              {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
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
                    ? 'WARAKA RASMI WA VIGEZO NA MASHARTI YA BIMA'
                    : 'OFFICIAL TRANSIT INSURANCE TERMS & CONDITIONS'}
                </span>
              </div>
              <h1 className="legal-sheet-h1">
                {isSw ? 'VIGEZO NA MASHARTI YA HUDUMA' : 'TERMS & CONDITIONS OF COVER'}
              </h1>
              <p className="legal-sheet-tagline">
                {isSw
                  ? '"Mkataba rasmi wa ulinzi wa vifurushi, barua na mizigo · LÖWE × POSTA Tanzania."'
                  : '"Official parcel, letter, and cargo transit insurance terms · LÖWE × POSTA Tanzania."'}
              </p>
            </div>

            <div className="legal-sheet-contact-block">
              <div className="legal-sheet-org">LÖWE Insurance Agency</div>
              <div>
                {isSw ? 'Toleo:' : 'Document Ref:'} <strong>LOWE-TC-v2.1</strong>
              </div>
              <div>
                {isSw ? 'Udhibiti:' : 'Framework:'} TIRA · Cap. 345
              </div>
              <div>Web: www.loweinsurance.co.tz</div>
            </div>
          </header>

          <div className="legal-sheet-sections">
            {CLAUSES.map((clause, idx) => (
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
              <div className="legal-sheet-footer-title">LÖWE Insurance Agency — Underwriting &amp; Governance</div>
              <div>Dar es Salaam, United Republic of Tanzania</div>
              <div>Official Partnership: LÖWE × Tanzania Posts Corporation (POSTA)</div>
            </div>
            <div className="legal-sheet-footer-right">
              <div style={{ fontWeight: 700, color: '#102A43' }}>
                {isSw ? 'Tovuti Rasmi' : 'Official Digital Portal'}
              </div>
              <div style={{ color: '#183B56', fontWeight: 600 }}>https://loweinsurance.co.tz</div>
              <div style={{ fontStyle: 'italic', color: '#627D98' }}>
                {isSw
                  ? 'Kwa kuendelea kutumia huduma zetu, unakubali masharti haya.'
                  : 'By continuing to use our services, you agree to these Terms.'}
              </div>
            </div>
          </footer>
        </div>
      </article>
    </div>
  )
}
