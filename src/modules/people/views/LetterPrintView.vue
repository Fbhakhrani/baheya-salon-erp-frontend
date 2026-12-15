<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { hrApi, meApi } from '../api'
import PrintSheet from '../components/PrintSheet.vue'
import type { Letter } from '../types'

/** An HR letter, written in the language the employee asked for, whatever the screen language. */
const props = defineProps<{ id: string; mine?: boolean }>()
const letter = ref<Letter | null>(null)
onMounted(async () => (letter.value = props.mine ? await meApi.letter(props.id) : await hrApi.letter(props.id)))

const ar = computed(() => letter.value?.language !== 'en')
const L = (en: string, arabic: string) => (ar.value ? arabic : en)

const date = (value: string | null | undefined, hijri = false) =>
  value
    ? new Intl.DateTimeFormat(
        ar.value
          ? hijri
            ? 'ar-SA-u-ca-islamic-umalqura-nu-latn'
            : 'ar-SA-u-ca-gregory-nu-latn'
          : hijri
            ? 'en-u-ca-islamic-umalqura'
            : 'en-GB',
        {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        },
      ).format(new Date(value))
    : ''
const money = (value: string | number | null | undefined) =>
  new Intl.NumberFormat(ar.value ? 'ar-SA-u-nu-latn' : 'en-GB', { style: 'currency', currency: 'SAR' }).format(Number(value ?? 0))
const country = (code: string) => new Intl.DisplayNames([ar.value ? 'ar' : 'en'], { type: 'region' }).of(code) ?? code
const pick = (record: { name_en: string; name_ar: string | null } | null | undefined) =>
  record ? (ar.value && record.name_ar) || record.name_en : ''

const titles: Record<string, [string, string]> = {
  salary_certificate: ['Salary certificate', 'شهادة راتب'],
  experience: ['Experience certificate', 'شهادة خبرة'],
  introduction: ['To whom it may concern', 'تعريف بالراتب'],
  no_objection: ['No objection letter', 'خطاب عدم ممانعة'],
}

const body = computed(() => {
  const l = letter.value!
  const e = l.employee
  const idLabel =
    e.id_type === 'national_id' ? L('national ID', 'الهوية الوطنية') : e.id_type === 'iqama' ? L('iqama', 'الإقامة') : L('ID', 'الهوية')
  const who = L(
    `${e.name_en}, ${e.nationality === 'SA' ? 'a Saudi' : `a ${country(e.nationality)}`} national, holder of ${idLabel} no. ${e.id_number ?? '—'}`,
    `${e.name_ar || e.name_en}، ${e.nationality === 'SA' ? 'سعودي' : country(e.nationality)} الجنسية، بموجب ${idLabel} رقم ${e.id_number ?? '—'}`,
  )
  const job = pick(e.position) || L('employee', 'موظف')
  const company = ar.value ? l.company?.legal_name_ar || l.company?.legal_name_en : l.company?.legal_name_en
  const lines: string[] = []
  if (l.type === 'experience') {
    lines.push(
      e.left_on
        ? L(
            `We certify that ${who} worked for ${company} as ${job} from ${date(e.hired_on)} to ${date(e.left_on)}.`,
            `تشهد ${company} بأن ${who} قد عمل لديها بوظيفة ${job} من ${date(e.hired_on)} حتى ${date(e.left_on)}.`,
          )
        : L(
            `We certify that ${who} has worked for ${company} as ${job} since ${date(e.hired_on)} and is still in our service.`,
            `تشهد ${company} بأن ${who} يعمل لديها بوظيفة ${job} منذ ${date(e.hired_on)} ولا يزال على رأس العمل.`,
          ),
    )
    lines.push(
      L('During this period we found them diligent and of good conduct.', 'وقد كان خلال هذه الفترة مثالًا للجد وحسن السيرة والسلوك.'),
    )
  } else if (l.type === 'no_objection') {
    lines.push(
      L(
        `${company} has no objection to ${who}, working with us as ${job} since ${date(e.hired_on)}, ${l.note ? l.note : 'proceeding with the purpose stated by the addressee'}.`,
        `لا تمانع ${company} في قيام ${who}، والذي يعمل لديها بوظيفة ${job} منذ ${date(e.hired_on)}، ${l.note ? l.note : 'بالغرض الموضح للجهة الموجه إليها الخطاب'}.`,
      ),
    )
  } else {
    lines.push(
      L(
        `We certify that ${who} works for ${company} as ${job} since ${date(e.hired_on)}.`,
        `تشهد ${company} بأن ${who} يعمل لديها بوظيفة ${job} منذ ${date(e.hired_on)}.`,
      ),
    )
    if (l.salary) {
      lines.push(L('Their monthly salary is as follows:', 'ويتقاضى راتبًا شهريًا على النحو التالي:'))
    }
  }
  lines.push(
    L(
      'This letter was issued at their request without any liability on the company.',
      'وقد أعطي هذا الخطاب بناءً على طلبه دون أدنى مسؤولية على الشركة.',
    ),
  )
  return lines
})
</script>

<template>
  <div v-if="!letter" class="grid min-h-screen place-items-center"><AppSpinner /></div>
  <PrintSheet v-else :title="L(titles[letter.type]![0], titles[letter.type]![1])" :company="letter.company" :lang="ar ? 'ar' : 'en'">
    <div class="mb-6 flex justify-between text-xs text-muted">
      <span>{{ L('Ref.', 'الرقم') }}: {{ letter.code }}</span>
      <span
        >{{ date(letter.decided_at ?? letter.created_at)
        }}<template v-if="ar"> — {{ date(letter.decided_at ?? letter.created_at, true) }}</template></span
      >
    </div>
    <p class="mb-4 font-semibold">{{ L('To', 'إلى') }}: {{ letter.addressed_to || L('Whom it may concern', 'من يهمه الأمر') }}</p>
    <p class="mb-4">{{ L('Greetings,', 'السلام عليكم ورحمة الله وبركاته، وبعد:') }}</p>
    <p v-for="(line, index) in body" :key="index" class="mb-3">{{ line }}</p>
    <table v-if="letter.salary && letter.type !== 'experience' && letter.type !== 'no_objection'" class="my-4 w-2/3 text-sm">
      <tbody>
        <tr class="border-b border-line">
          <td class="py-1.5">{{ L('Basic salary', 'الراتب الأساسي') }}</td>
          <td class="text-end tabular-nums">{{ money(letter.salary.basic) }}</td>
        </tr>
        <tr class="border-b border-line">
          <td class="py-1.5">{{ L('Housing allowance', 'بدل السكن') }}</td>
          <td class="text-end tabular-nums">
            {{ letter.salary.housing_in_kind ? L('Provided in kind', 'سكن عيني') : money(letter.salary.housing) }}
          </td>
        </tr>
        <tr class="border-b border-line">
          <td class="py-1.5">{{ L('Transport allowance', 'بدل النقل') }}</td>
          <td class="text-end tabular-nums">{{ money(letter.salary.transport) }}</td>
        </tr>
        <tr v-if="Number(letter.salary.other)" class="border-b border-line">
          <td class="py-1.5">{{ L('Other allowances', 'بدلات أخرى') }}</td>
          <td class="text-end tabular-nums">{{ money(letter.salary.other) }}</td>
        </tr>
        <tr class="font-semibold">
          <td class="py-1.5">{{ L('Total', 'الإجمالي') }}</td>
          <td class="text-end tabular-nums">{{ money(letter.salary.total) }}</td>
        </tr>
      </tbody>
    </table>
    <p class="mt-8">{{ L('Kind regards,', 'وتقبلوا وافر التحية والتقدير،') }}</p>
    <div class="mt-16 w-56 border-t border-ink pt-2 text-center text-xs">{{ L('Human Resources', 'إدارة الموارد البشرية') }}</div>
  </PrintSheet>
</template>
