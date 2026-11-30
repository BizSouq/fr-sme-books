<template>
  <FrappeBottomSheet
    v-if="isMobile"
    :open="true"
    :title="title"
    @update:open="(open: boolean) => !open && routeToPrevious()"
  >
    <div class="px-4">
      <FrappeTabButtons
        v-if="canPickVariant"
        v-model="mode"
        class="mb-3"
        :options="modeOptions"
      />
      <VariantQuickCreate
        v-if="canPickVariant"
        v-show="mode === 'variant'"
        class="-mx-3"
        :typed="typedName"
        @matched="mode = 'variant'"
        @done="linkVariant"
      />
      <template v-if="mode === 'new'">
        <TwoColumnForm v-if="doc" ref="form" :doc="doc" :fields="sheetFields" />
        <FormSkeleton v-else class="py-4" />
      </template>
      <MobileSheetFooter
        v-if="mode === 'new' && (doc?.canSave || doc?.canSubmit)"
        class="*:flex-1"
      >
        <FrappeButton
          v-if="doc.canSave"
          size="lg"
          variant="solid"
          :label="t`Save`"
          @click="sync"
        />
        <FrappeButton
          v-else
          size="lg"
          variant="solid"
          :label="t`Submit`"
          @click="submit"
        />
      </MobileSheetFooter>
    </div>
  </FrappeBottomSheet>
  <div
    v-else
    class="flex h-full w-quick-edit flex-col border-s border-outline-gray-1 bg-surface-base"
  >
    <div
      class="flex h-12 shrink-0 items-center gap-2 border-b border-outline-gray-1 px-3"
    >
      <h2 class="min-w-0 flex-1 truncate text-lg-semibold text-ink-gray-8">
        {{ title }}
      </h2>
      <!-- Subtle: the page beside the panel keeps the one solid button. -->
      <FrappeButton v-if="mode === 'new' && doc?.canSave" @click="sync">
        {{ t`Save` }}
      </FrappeButton>
      <FrappeButton
        v-else-if="mode === 'new' && doc?.canSubmit"
        @click="submit"
      >
        {{ t`Submit` }}
      </FrappeButton>

      <FrappeButton
        variant="ghost"
        icon="lucide-x"
        :label="t`Close quick edit`"
        :tooltip="t`Close quick edit`"
        @click="routeToPrevious"
      />
    </div>

    <FrappeScrollArea class="min-h-0 flex-1" viewport-class="pb-10">
      <FormSkeleton v-if="!doc" class="p-3" />
      <div
        v-if="canPickVariant"
        class="border-b border-outline-gray-1 p-3"
        data-testid="item-create-mode"
      >
        <FrappeTabButtons
          v-model="mode"
          class="w-full [&_button]:flex-1"
          :options="modeOptions"
        />
      </div>
      <VariantQuickCreate
        v-if="canPickVariant"
        v-show="mode === 'variant'"
        :typed="typedName"
        @matched="mode = 'variant'"
        @done="linkVariant"
      />
      <div
        v-if="mode === 'new' && doc && (imageField || isTitleEditable)"
        class="flex min-h-14 items-center gap-3 border-b border-outline-gray-1 p-3"
      >
        <AttachImage
          v-if="imageField"
          class="shrink-0"
          size="small"
          :df="imageField"
          :value="String(doc[imageField.fieldname] ?? '')"
          :letter-placeholder="letterPlaceHolder"
          @change="(value: DocValue) => valueChange(imageField as Field, value)"
        />
        <FormControl
          v-if="titleField && isTitleEditable"
          ref="titleControl"
          class="min-w-0 flex-1"
          :border="true"
          :df="titleField"
          :value="doc[titleField.fieldname]"
          @change="(value: DocValue) => valueChange(titleField as Field, value)"
        />
      </div>

      <!-- Rest of the form -->
      <TwoColumnForm
        v-if="doc && mode === 'new'"
        ref="form"
        class="w-full"
        :doc="doc"
        :fields="fields"
        :column-ratio="[1.1, 2]"
      />
    </FrappeScrollArea>
  </div>
</template>
<script lang="ts">
import {
  BottomSheet as FrappeBottomSheet,
  Button as FrappeButton,
  ScrollArea as FrappeScrollArea,
  TabButtons as FrappeTabButtons,
} from 'frappe-ui';
import { DocValue } from 'fyo/core/types';
import { Field, Schema } from 'schemas/types';
import AttachImage from 'src/components/Controls/AttachImage.vue';
import FormControl from 'src/components/Controls/FormControl.vue';
import VariantQuickCreate from 'src/components/ItemVariants/VariantQuickCreate.vue';
import TwoColumnForm from 'src/components/TwoColumnForm.vue';
import MobileSheetFooter from 'src/mobile/MobileSheetFooter.vue';
import FormSkeleton from 'src/pages/CommonForm/FormSkeleton.vue';
import { handleErrorWithDialog } from 'src/errorHandling';
import { getCount } from 'src/frappe/api';
import { forgetFrappeDoc } from 'src/frappe/documents';
import { LINK_INSTEAD } from 'src/utils/doc';
import { getField, getFields, getSchema } from 'src/frappe/registry';
import { useBooksDoc } from 'src/frappe/useBooksDoc';
import { shortcutsKey } from 'src/utils/injectionKeys';
import {
  commonDocSubmit,
  commonDocSync,
  focusOrSelectFormControl,
} from 'src/utils/ui';
import { isMobile } from 'src/utils/viewport';
import { getQuickEditFieldnames } from 'src/utils/sheetFields';
import { useDocShortcuts } from 'src/utils/vueUtils';
import { computed, defineComponent, inject, ref } from 'vue';

export default defineComponent({
  name: 'QuickEditForm',
  components: {
    FrappeBottomSheet,
    FrappeButton,
    FrappeScrollArea,
    FrappeTabButtons,
    FormControl,
    VariantQuickCreate,
    FormSkeleton,
    MobileSheetFooter,
    TwoColumnForm,
    AttachImage,
  },
  provide() {
    return {
      doc: computed(() => this.doc),
    };
  },
  props: {
    name: { type: String, required: true },
    schemaName: { type: String, required: true },
    hideFields: { type: Array, default: () => [] },
    showFields: { type: Array, default: () => [] },
  },
  emits: ['close'],
  setup() {
    const { doc, load: loadDoc } = useBooksDoc();
    const shortcuts = inject(shortcutsKey);

    let context = 'QuickEditForm';
    if (shortcuts) {
      context = useDocShortcuts(shortcuts, doc, context, true);
    }

    return {
      form: ref<InstanceType<typeof TwoColumnForm> | null>(null),
      doc,
      loadDoc,
      context,
      shortcuts,
      isMobile,
    };
  },
  data() {
    return {
      titleField: null,
      imageField: null,
      canPickVariant: false,
      mode: 'new',
    } as {
      titleField: null | Field;
      imageField: null | Field;
      /** Whether a new item for a row can instead be a size or color of an article. */
      canPickVariant: boolean;
      mode: 'new' | 'variant';
    };
  },
  computed: {
    modeOptions() {
      return [
        { label: this.t`New item`, value: 'new' },
        { label: this.t`From article`, value: 'variant' },
      ];
    },
    /** The name typed in the row's item search, which the new item starts with. */
    typedName(): string {
      return String(this.doc?.item_name ?? '');
    },
    letterPlaceHolder() {
      if (!this.doc) {
        return '';
      }

      const fn = this.titleField?.fieldname ?? 'name';
      const value = this.doc.get(fn);
      if (typeof value === 'string') {
        return value[0];
      }

      return '';
    },
    title(): string {
      if (!this.doc) {
        return this.schema.label;
      }

      if (this.doc.notInserted) {
        return this.t`New ${this.schema.label}`;
      }

      const title = this.titleField && this.doc.get(this.titleField.fieldname);
      return String(title || this.doc.name);
    },
    /** A new document named by hand takes its name in the form. */
    isTitleEditable(): boolean {
      return (
        !!this.titleField &&
        !!this.doc?.notInserted &&
        this.doc.schema.naming === 'manual'
      );
    },
    sheetFields(): Field[] {
      const fields = this.fields as Field[];
      if (!this.isTitleEditable || fields.includes(this.titleField!)) {
        return fields;
      }

      return [this.titleField!, ...fields];
    },
    schema(): Schema {
      return getSchema(this.schemaName)!;
    },
    fields() {
      if (!this.schema) {
        return [];
      }

      const fieldnames = getQuickEditFieldnames(
        this.schema,
        this.hideFields as string[],
        this.showFields as string[]
      );
      return getFields(this.schemaName, fieldnames);
    },
  },
  activated() {
    this.setShortcuts();
  },
  async mounted() {
    await this.initialize();

    this.setShortcuts();
  },
  methods: {
    setShortcuts() {
      this.shortcuts?.set(this.context, ['Escape'], async () => {
        await this.routeToPrevious();
      });
    },
    async initialize() {
      if (!this.schema) {
        return;
      }

      this.setFields();
      await this.setDoc();
      if (!this.doc) {
        return;
      }

      focusOrSelectFormControl(this.doc, this.$refs.titleControl, false);
      await this.setCanPickVariant();
    },
    async setCanPickVariant() {
      const doc = this.doc;
      if (
        this.schemaName !== 'Item' ||
        !doc?.notInserted ||
        !doc.hasListener(LINK_INSTEAD)
      ) {
        return;
      }

      try {
        this.canPickVariant =
          (await getCount('Books Item', [['has_variants', '=', 1]], [])) > 0;
      } catch {
        this.canPickVariant = false;
      }
    },
    /** Puts an article's size or color on the row in place of the new item. */
    async linkVariant(name: string) {
      const doc = this.doc;
      if (!doc) {
        return;
      }

      forgetFrappeDoc(doc);
      await doc.trigger(LINK_INSTEAD, name);
    },
    setFields() {
      const titleFieldName = this.schema.titleField ?? 'name';
      this.titleField = getField(this.schemaName, titleFieldName) ?? null;
      this.imageField = getField(this.schemaName, 'image') ?? null;
    },
    async setDoc() {
      try {
        await this.loadDoc(this.schemaName, this.name);
      } catch (error) {
        await handleErrorWithDialog(error, undefined, true);
        return this.$router.back();
      }
    },
    valueChange(field: Field, value: DocValue) {
      this.form?.onChange(field, value);
    },
    async sync() {
      if (!this.doc) {
        return;
      }

      await commonDocSync(this.doc);
    },
    async submit() {
      if (!this.doc) {
        return;
      }

      await commonDocSubmit(this.doc);
    },
    async routeToPrevious() {
      if (this.doc?.dirty && this.doc?.inserted) {
        await this.doc.load();
      }

      if (this.doc && this.doc.notInserted) {
        await this.doc.delete();
      }

      this.$router.back();
    },
  },
});
</script>
