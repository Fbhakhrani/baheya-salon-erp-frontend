import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import AppInput from '@/components/ui/AppInput.vue'

/** A form that keeps its errors until the next save, as the real forms do. */
const Form = defineComponent({
  setup() {
    const price = ref('')
    const error = ref<string | undefined>('The amount is required.')
    return { price, error }
  },
  render() {
    return h(AppInput, {
      modelValue: this.price,
      'onUpdate:modelValue': (value: string | number | null | undefined) => (this.price = String(value ?? '')),
      error: this.error,
    })
  },
})

describe('AppInput errors', () => {
  it('stops showing a saved error once the field is changed', async () => {
    const wrapper = mount(Form)
    expect(wrapper.text()).toContain('The amount is required.')
    expect(wrapper.find('input').classes()).toContain('border-danger')

    await wrapper.find('input').setValue('50')

    expect(wrapper.text()).not.toContain('The amount is required.')
    expect(wrapper.find('input').classes()).not.toContain('border-danger')
  })

  it('shows the error again when the next save refuses the field', async () => {
    const wrapper = mount(Form)
    await wrapper.find('input').setValue('50')

    wrapper.vm.error = undefined
    await wrapper.vm.$nextTick()
    wrapper.vm.error = 'The amount must be at least 1.'
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('The amount must be at least 1.')
  })
})
