<template>
  <div class="flex flex-col gap-5 p-3" data-testid="variant-quick-create">
    <p class="text-base text-ink-gray-6">
      {{
        t`Pick the article, then the size and color that is missing. Books makes the item and puts it on your row.`
      }}
    </p>

    <Link
      :df="articleField"
      :value="article"
      :border="true"
      :show-label="true"
      @change="setArticle"
    />

    <p v-if="error" class="text-base text-ink-red-6">{{ error }}</p>
    <div
      v-else-if="article && !data"
      class="h-28 animate-pulse rounded-lg bg-surface-gray-2"
    />
    <p
      v-else-if="data && !data.attributes.length"
      class="text-base text-ink-gray-6"
    >
      {{ t`This article has no sizes or colors yet. Add them on its item.` }}
    </p>

    <template v-else-if="data">
      <fieldset
        v-for="attribute of data.attributes"
        :key="attribute.attribute"
        class="flex flex-col gap-2"
      >
        <legend class="mb-2 text-base font-semibold text-ink-gray-8">
          {{ attribute.attribute }}
        </legend>
        <div class="flex flex-wrap gap-2" role="radiogroup">
          <button
            v-for="value of attribute.values"
            :key="value.value"
            type="button"
            role="radio"
            class="flex min-h-9 min-w-11 items-center justify-center gap-2 rounded-lg border px-3 text-base font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-outline-gray-4"
            :class="
              chosen[attribute.attribute] === value.value
                ? 'border-transparent bg-surface-gray-10 text-white'
                : 'border-outline-gray-2 bg-surface-base text-ink-gray-8 hover:bg-surface-gray-2'
            "
            :aria-checked="chosen[attribute.attribute] === value.value"
            :data-value="value.value"
            @click="choose(attribute.attribute, value.value)"
          >
            <span
              v-if="value.color"
              class="size-4 rounded-full border border-outline-gray-2"
              :style="{ background: value.color }"
              aria-hidden="true"
            />
            {{ value.value }}
          </button>
        </div>
      </fieldset>

      <label v-if="!existing" class="flex max-w-60 flex-col gap-1.5">
        <span class="text-sm text-ink-gray-6">{{ t`Selling price` }}</span>
        <FrappeTextInput
          v-model="rate"
          type="number"
          min="0"
          data-testid="variant-rate"
          :placeholder="String(articleRate)"
        />
      </label>

      <div
        class="flex flex-col gap-3 rounded-lg bg-surface-gray-1 p-3"
        data-testid="variant-summary"
      >
        <p class="text-base text-ink-gray-7">{{ summary }}</p>
        <FrappeButton
          variant="solid"
          size="md"
          :disabled="!isComplete || isSaving"
          :loading="isSaving"
          :label="existing ? t`Add to row` : t`Create and add to row`"
          @click="addToRow"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { t } from 'fyo';
import {
  Button as FrappeButton,
  TextInput as FrappeTextInput,
} from 'frappe-ui';
import type { TargetField } from 'schemas/types';
import Link from 'src/components/Controls/Link.vue';
import { getDocuments, type Filter } from 'src/frappe/api';
import { searchFrappeLink } from 'src/frappe/link';
import { getErrorMessage } from 'src/utils';
import { showToast } from 'src/utils/interactive';
import {
  createVariants,
  findVariant,
  getArticleQueries,
  getVariantLabel,
  getVariants,
  guessVariantValues,
  type VariantData,
} from 'src/utils/itemVariants';
import { computed, onMounted, ref } from 'vue';

/**
 * Adds a missing size or color of an article from the item a row is creating:
 * pick the article and its values, and the row gets that variant, made now
 * when the article lacks it. The typed name picks what it can, as
 * "Oxford Black 42" picks Oxford, Black and 42.
 */
const props = defineProps<{ typed?: string }>();
const emit = defineEmits<{
  done: [item: string];
  /** The typed name holds a size or color of an article, so it is likely one. */
  matched: [];
}>();

const articleFilters: Filter[] = [['has_variants', '=', 1]] as Filter[];
const articleField = {
  fieldname: 'article',
  fieldtype: 'Link',
  target: 'Item',
  label: t`Article`,
  placeholder: t`Search an article with sizes`,
  create: false,
  filters: articleFilters,
} as TargetField;

const article = ref('');
const articleName = ref('');
const articleRate = ref(0);
const data = ref<VariantData>();
const chosen = ref<Record<string, string>>({});
const rate = ref('');
const error = ref('');
const isSaving = ref(false);

const isComplete = computed(
  () =>
    !!data.value?.attributes.length &&
    data.value.attributes.every(({ attribute }) => !!chosen.value[attribute])
);
const existing = computed(() =>
  data.value && isComplete.value
    ? findVariant(data.value, chosen.value)
    : undefined
);
const summary = computed(() => {
  if (!data.value || !isComplete.value) {
    return t`Pick one of each to continue.`;
  }

  if (existing.value) {
    return t`${existing.value.item_name} already exists. It goes on the row as it is.`;
  }

  const label = getVariantLabel(
    { values: chosen.value },
    data.value.attributes
  );
  return t`Creates ${articleName.value || article.value} - ${label}`;
});

onMounted(async () => {
  const typed = props.typed?.trim();
  if (!typed) {
    return;
  }

  try {
    for (const query of getArticleQueries(typed)) {
      const [match] = await searchFrappeLink('Item', query, articleFilters, 1);
      if (match) {
        await setArticle(match.value, typed);
        if (Object.keys(chosen.value).length) {
          emit('matched');
        }
        return;
      }
    }
  } catch {
    // The user picks the article by hand.
  }
});

async function setArticle(value: string, typed?: string) {
  article.value = value ?? '';
  data.value = undefined;
  chosen.value = {};
  error.value = '';
  if (!article.value) {
    return;
  }

  try {
    const [variants, [details]] = await Promise.all([
      getVariants(article.value),
      getDocuments('Books Item', {
        fields: ['item_name', 'standard_rate'],
        filters: [['name', '=', article.value]],
        limit: 1,
      }),
    ]);
    articleName.value = String(details?.item_name ?? '');
    articleRate.value = Number(details?.standard_rate ?? 0);
    data.value = variants;
    chosen.value = typed ? guessVariantValues(variants.attributes, typed) : {};
  } catch (err) {
    error.value = getErrorMessage(err as Error);
  }
}

function choose(attribute: string, value: string) {
  chosen.value = { ...chosen.value, [attribute]: value };
}

async function addToRow() {
  if (!data.value || !isComplete.value) {
    return;
  }

  if (existing.value) {
    emit('done', existing.value.name);
    return;
  }

  isSaving.value = true;
  error.value = '';
  try {
    const values = Object.fromEntries(
      Object.entries(chosen.value).map(([attribute, value]) => [
        attribute,
        [value],
      ])
    );
    const price = rate.value === '' ? undefined : Number(rate.value);
    const { created } = await createVariants(article.value, values, price);
    const name =
      created[0] ??
      findVariant(await getVariants(article.value), chosen.value)?.name;
    if (!name) {
      return;
    }

    showToast({ type: 'success', message: t`Created ${name}` });
    emit('done', name);
  } catch (err) {
    error.value = getErrorMessage(err as Error);
  } finally {
    isSaving.value = false;
  }
}
</script>
