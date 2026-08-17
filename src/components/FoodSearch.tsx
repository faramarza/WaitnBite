import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { FoodItem } from '../domain/types';
import { formatKcal } from '../domain/units';
import { createId } from '../lib/id';
import { services, type NutritionSearchResult } from '../services';
import { useTheme } from '../theme';
import { TextField } from './fields';
import { AppText, Card, Divider, Row } from './ui';

/**
 * Food search.
 *
 * Talks to whichever `NutritionService` is configured, debounced so a remote
 * database isn't hit on every keystroke. Results convert straight into
 * `FoodItem`s so callers don't have to know the service's shape.
 */
export function FoodSearch({
  onSelect,
  placeholder = 'Search foods…',
  autoFocus,
}: {
  onSelect: (item: FoodItem) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NutritionSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      const found = await services().nutrition.search(query, 16);
      if (!cancelled) {
        setResults(found);
        setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <TextField value={query} onChange={setQuery} placeholder={placeholder} autoFocus={autoFocus} />

      {loading && results.length === 0 ? (
        <ActivityIndicator style={{ marginTop: theme.spacing.md }} color={theme.colors.accent} />
      ) : null}

      <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
        {results.length === 0 && !loading ? (
          <AppText variant="callout" tone="secondary" style={{ paddingVertical: theme.spacing.lg }}>
            Nothing matched “{query}”. Try a simpler word, like “rice” or “chicken”.
          </AppText>
        ) : null}

        {results.map((result, index) => (
          <View key={result.id}>
            {index > 0 ? <Divider /> : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => onSelect(toFoodItem(result))}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Row style={{ paddingVertical: theme.spacing.sm }} gap={theme.spacing.sm}>
                <View style={{ flex: 1 }}>
                  <AppText variant="callout">{result.name}</AppText>
                  <AppText variant="caption" tone="tertiary">
                    {result.brand ? `${result.brand} · ` : ''}
                    {result.portionLabel}
                  </AppText>
                </View>
                <AppText variant="callout" numeric>
                  {formatKcal(result.kcal)}
                </AppText>
                <Ionicons name="add-circle" size={22} color={theme.colors.accent} />
              </Row>
            </Pressable>
          </View>
        ))}
      </Card>
    </View>
  );
}

export function toFoodItem(result: NutritionSearchResult): FoodItem {
  return {
    id: createId('item'),
    name: result.name,
    kcal: result.kcal,
    portionLabel: result.portionLabel,
    quantity: 1,
    grams: result.grams,
    protein: result.protein,
    carbs: result.carbs,
    fat: result.fat,
    // Database entries are label-accurate for the stated portion; the portion
    // the user actually ate is the uncertain part, and that's editable.
    confidence: 'high',
    source: 'database',
  };
}
