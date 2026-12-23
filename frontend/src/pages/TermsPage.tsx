import React from 'react'
import { ShieldIcon } from '../components/Icons'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  onBack?: () => void
}

interface Clause {
  titleEn: string
  titleSw: string
  bodyEn: string[]
  bodySw: string[]
}

const CLAUSES: Clause[] = [
  {
    titleEn: '1. Parties, Acceptance & Binding Effect',
    titleSw: '1. Wahusika, Ridhaa na Nguvu ya Kisheria',
    bodyEn: [
      'By registering any parcel, cargo, or letter ("Shipment") for protection through LIPCAMS, completing payment via AzamPay Mobile Money or POSTA counter settlement, or accessing the e-Service portal, the Sender, Receiver, and Customer unconditionally agree to be bound by these Terms and Conditions.',
      'Coverage is provided and administered directly by LÖWE Insurance Agency ("LÖWE") in partnership with Tanzania Posts Corporation ("POSTA") under applicable guidelines of the Tanzania Insurance Regulatory Authority (TIRA).',
    ],
    bodySw: [
      'Kwa kusajili kifurushi, mzigo, au barua ("Mzigo") kupitia LIPCAMS, kukamilisha malipo kupitia AzamPay au kaunta ya POSTA, au kutumia huduma ya e-Service, Mtumaji, Mpokeaji, na Mteja wanakubali bila masharti kufungwa na Vigezo na Masharti haya.',
      'Bima hii inatolewa na kusimamiwa moja kwa moja na LÖWE Insurance Agency ("LÖWE") kwa ushirikiano na Shirika la Posta Tanzania ("POSTA") chini ya miongozo ya Mamlaka ya Usimamizi wa Bima Tanzania (TIRA).',
    ],
  },
  {
    titleEn: '2. AzamPay Mobile Money & Payment Processing Terms',
    titleSw: '2. Malipo ya Simu (AzamPay) na Masharti ya Miamala',
    bodyEn: [
      'All mobile money premiums processed via AzamPay (M-Pesa, Tigo Pesa / Mixx by Yas, Airtel Money, Halopesa, or AzamPesa) are valid ONLY once confirmed and reconciled as paid inside LIPCAMS. Initiating a prompt without final payment confirmation does NOT create active insurance cover.',
      'Third-party payment gateway transaction fees, mobile network charges, and statutory levies deducted during settlement are strictly non-refundable. LÖWE bears no liability for delays, duplicate user-initiated deductions, wrong phone numbers entered by the customer, or temporary outages on mobile money networks or payment processors.',
      'Where a verified duplicate payment occurs due to a confirmed gateway error, any approved refund shall be processed solely through Maker-Checker approval, net of non-recoverable transaction and administrative fees, within 14–30 business days.',
    ],
    bodySw: [
      'Malipo yote ya bima kupitia AzamPay (M-Pesa, Tigo Pesa / Mixx by Yas, Airtel Money, Halopesa, au AzamPesa) yanakuwa halali TU baada ya kuthibitishwa na kuhakikiwa ndani ya LIPCAMS. Kuanzisha ombi la malipo bila uthibitisho wa mwisho HAKUUNDI bima hai.',
      'Ada za miamala ya simu, makato ya mtandao, na tozo za kisheria hazirudishwi. LÖWE haiwajibiki kwa ucheleweshaji wa mitandao ya simu, makosa ya mteja kuweka namba isiyo sahihi, au kukatika kwa huduma za malipo kwa muda.',
      'Pale malipo ya ziada yatakapothibitishwa, marejesho yoyote yatakayoidhinishwa yatapitia uthibitisho wa Maker-Checker na yatakatwa gharama za miamala na utawala, ndani ya siku 14–30 za kazi.',
    ],
  },
  {
    titleEn: '3. Letter ("Barua") & Parcel Pricing Terms',
    titleSw: '3. Viwango vya Barua na Vifurushi',
    bodyEn: [
      'Each registered Letter ("Barua") carries a fixed flat protection fee of TZS 550 per letter item. Multi-letter batches are billed strictly as TZS 550 multiplied by the declared number of letters.',
      'Parcel and cargo premiums are calculated using the active LÖWE tariff schedule based on product class, destination, commodity risk loading, selected coverage plan, and declared value. LÖWE reserves the right to adjust tariff rates, minimum premiums, and loadings prospectively at any time.',
      'Letter protection covers documented transit loss only while strictly inside POSTA custody and excludes cash, bearer instruments, negotiable securities, jewelry, or consequential losses.',
    ],
    bodySw: [
      'Kila Barua iliyosajiliwa inatozwa ada maalum ya TZS 550 kwa kila barua. Barua nyingi zinatozwa TZS 550 ikizidishwa na idadi ya barua zilizosajiliwa.',
      'Malipo ya vifurushi na mizigo yanakokotolewa kulingana na viwango vinavyotumika vya LÖWE, aina ya bidhaa, safari, mpango wa bima, na thamani iliyotangazwa. LÖWE ina haki ya kurekebisha viwango wakati wowote kwa mizigo ijayo.',
      'Ulinzi wa barua unahusu upotevu uliothibitishwa ukiwa chini ya POSTA pekee na hauhusishi fedha taslimu, hati za thamani zinazoweza kubadilishwa kuwa pesa, vito, au hasara ya kibiashara isiyo ya moja kwa moja.',
    ],
  },
  {
    titleEn: '4. Handover Verification, SMS Claim Link & Finality of Receipt',
    titleSw: '4. Uthibitisho wa Kupokea, Kiungo cha SMS na Ukomo wa Madai',
    bodyEn: [
      'Upon handover of any parcel, cargo, or letter at a POSTA counter, the customer receives a unique, expiring SMS verification & claim link on the e-Service portal (valid for up to 72 hours unless otherwise stated).',
      'Once the Receiver confirms receipt in GOOD condition via the QR/OTP link or POSTA Assisted Handover — OR fails to lodge a documented dispute within the verification window — LÖWE’s transit liability terminates PERMANENTLY and FINALLY. No subsequent damage, shortage, or tampering claim shall be entertained.',
      'Any claim of damage, breakage, or short delivery MUST be supported by clear photographic evidence captured at the POSTA counter prior to departure and compared against origin dispatch photos.',
    ],
    bodySw: [
      'Wakati wa kukabidhiwa kifurushi, mzigo, au barua kaunta ya POSTA, mteja anatumiwa kiungo maalum cha SMS cha e-Service chenye muda maalum (hadi saa 72) ili kuthibitisha kupokea au kuripoti tatizo.',
      'Mara Mpokeaji anapothibitisha kuwa mzigo uko SALAMA kupitia QR/OTP au POSTA Assisted Handover — AU akishindwa kuripoti tatizo ndani ya muda uliopangwa — dhima ya LÖWE inakwisha KABISA. Hakuna dai la baadaye la uharibifu au upungufu litakalokubaliwa.',
      'Dai lolote la uharibifu, kuvunjika, au upungufu LAZIMA liwe na picha wazi za ushahidi zilizopigwa kaunta ya POSTA kabla ya kuondoka na kulinganishwa na picha za awali za dispatch.',
    ],
  },
  {
    titleEn: '5. Honest Declaration, Packaging & Fraud Prevention',
    titleSw: '5. Utangazaji Sahihi, Ufungashaji na Kuzuia Udanganyifu',
    bodyEn: [
      'The Sender warrants that all declared values, item descriptions, weights, quantities, and recipient contact details are complete, accurate, and truthful. Under-declaration or misrepresentation immediately voids coverage and forfeits all premiums paid.',
      'Fragile, electronic, medical, liquid, or high-value items must be properly packaged and photographed at dispatch. LÖWE reserves the absolute right to decline coverage or reject any claim arising from inadequate packaging, concealed prohibited goods, or suspected split-shipment/fraud activity.',
    ],
    bodySw: [
      'Mtumaji anathibitisha kuwa thamani, maelezo ya bidhaa, uzito, idadi, na mawasiliano ya mpokeaji ni sahihi na ya kweli. Kutoa taarifa za uongo kunabatilisha bima mara moja na malipo hayarudishwi.',
      'Vitu vinavyovunjika, vifaa vya kielektroniki, dawa, vimiminika, au mizigo ya thamani kubwa lazima vifungashwe vizuri na kupigwa picha kabla ya kusafirishwa. LÖWE ina haki kamili ya kukataa bima au dai linalotokana na ufungashaji dhaifu, bidhaa zilizozuiliwa, au dalili za udanganyifu.',
    ],
  },
  {
    titleEn: '6. Strict Exclusions, Deductibles & Liability Cap',
    titleSw: '6. Visivyolindwa, Makato (Excess) na Kikomo cha Malipo',
    bodyEn: [
      'LÖWE is NOT liable for: (a) cash, bullion, jewelry, antiques, illegal/restricted items, or unrefrigerated perishables; (b) ordinary wear, inherent vice, moisture/humidity spoilage, or internal mechanical/electrical failure; (c) consequential, indirect, or loss-of-profit claims; (d) acts of God, war, riots, civil unrest, strikes, government seizure, customs confiscation, or Force Majeure.',
      'Every approved claim is subject to the applicable plan deductible/excess (Standard & Comprehensive: 5% of claim, min TZS 25,000; Fragile Shield: 10% of claim, min TZS 50,000). Under NO circumstances shall LÖWE’s maximum liability exceed the verified declared value, the actual replacement/repair value (whichever is lower), or the policy liability limit.',
    ],
    bodySw: [
      'LÖWE HAIWAJIBIKI kwa: (a) fedha taslimu, vito, bidhaa za kale, vitu haramu au vinavyoharibika bila jokofu; (b) uchakavu wa kawaida, kuharibika kiasili, unyevu, au hitilafu ya ndani ya mitambo/umeme; (c) hasara isiyo ya moja kwa moja au kukosa faida; (d) majanga ya asili, vita, ghasia, migomo, kuzuiliwa na serikali au forodha (Force Majeure).',
      'Kila dai litakaloidhinishwa litakatwa excess husika (Standard/Comprehensive: 5%, min TZS 25,000; Fragile Shield: 10%, min TZS 50,000). Kwa hali yoyote malipo ya LÖWE hayatazidi thamani iliyotangazwa, thamani halisi ya soko, au kikomo cha sera.',
    ],
  },
  {
    titleEn: '7. Claims Assessment, Subrogation & Dispute Resolution',
    titleSw: '7. Tathmini ya Madai, Subrogation na Utatuzi wa Migogoro',
    bodyEn: [
      'LÖWE retains sole discretion to verify, assess, approve, settle (via repair, replacement, or cash payout), or decline any claim based on documented chain-of-custody evidence, dispatch vs. handover photos, and policy terms.',
      'Upon payment of any claim, LÖWE assumes full rights of subrogation against any liable third party. These Terms are governed by the laws of the United Republic of Tanzania. Any unresolved dispute shall first undergo good-faith negotiation, followed by TIRA dispute channels or arbitration/courts of competent jurisdiction in Dar es Salaam, Tanzania.',
    ],
    bodySw: [
      'LÖWE ina mamlaka ya mwisho kuchunguza, kutathmini, kuidhinisha, kulipa (kwa ukarabati, mbadala, au fedha), au kukataa dai lolote kulingana na ushahidi wa safari, picha za awali na za mwisho, na masharti ya sera.',
      'Baada ya kulipa dai, LÖWE inapata haki kamili ya kufuatilia fidia dhidi ya upande mwingine unaohusika (subrogation). Masharti haya yanaongozwa na sheria za Jamhuri ya Muungano wa Tanzania. Migogoro itatatuliwa kwanza kwa majadiliano, kisha kupitia mifumo ya TIRA au mahakama zenye mamlaka jijini Dar es Salaam.',
    ],
  },
]

export const TermsPage: React.FC<Props> = ({ lang, onBack }) => {
  const isSw = lang === 'sw'

  return (
    <div className="auth-shell" style={{ alignItems: 'flex-start' }}>
      <div className="card" style={{ width: '100%', maxWidth: 860 }}>
        <div className="card-header" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldIcon size={20} />
            <h2>{isSw ? 'Vigezo na Masharti ya Huduma (LIPCAMS)' : 'Terms & Conditions of Cover'}</h2>
          </div>
          {onBack && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
              {isSw ? '← Rudi' : '← Back'}
            </button>
          )}
        </div>

        <p className="muted" style={{ marginTop: 0, marginBottom: 18 }}>
          {isSw
            ? 'Toleo: LIPCAMS-TC-v1.0 · LÖWE Insurance Agency × POSTA Tanzania · Inajumuisha malipo ya AzamPay, ada ya barua (TZS 550), na uthibitisho wa kupokea kwa SMS/e-Service.'
            : 'Version: LIPCAMS-TC-v1.0 · LÖWE Insurance Agency × POSTA Tanzania · Covers AzamPay mobile money payments, TZS 550 letter protection, and SMS/e-Service handover verification.'}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {CLAUSES.map((clause, idx) => (
            <section
              key={idx}
              style={{
                padding: '14px 16px',
                background: 'var(--surface-alt)',
                borderRadius: 12,
                borderLeft: '3px solid var(--secondary)',
              }}
            >
              <h3 style={{ fontSize: 14.5, marginBottom: 8 }}>
                {isSw ? clause.titleSw : clause.titleEn}
              </h3>
              {(isSw ? clause.bodySw : clause.bodyEn).map((para, pIdx) => (
                <p
                  key={pIdx}
                  style={{
                    margin: pIdx === 0 ? 0 : '8px 0 0',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    color: 'var(--ink-soft)',
                  }}
                >
                  {para}
                </p>
              ))}
            </section>
          ))}
        </div>

        <p className="smallprint" style={{ marginTop: 18 }}>
          {isSw
            ? 'Kwa kuendelea kutumia LIPCAMS, e-Service, au kulipa kupitia AzamPay / POSTA, unathibitisha umesoma na kukubaliana na Vigezo na Masharti haya.'
            : 'By continuing to use LIPCAMS, e-Service, or paying via AzamPay / POSTA, you confirm that you have read and agreed to these Terms and Conditions.'}
        </p>
      </div>
    </div>
  )
}
