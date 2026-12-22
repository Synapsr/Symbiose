import type { Recap } from '@symbiose/shared';
import type { Ref } from 'react';
import Svg, { G, Path, Text } from 'react-native-svg';

import { CARD } from '@/components/progress/share-card';
import { BOURGEON, bourgeonPath } from '@/components/ui/bourgeon-path';
import { HorizonDrawing, MOMENT_LIGHTS } from '@/components/ui/horizon';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cardStats, wrapWords } from '@/lib/recap-logic';
import { Fonts } from '@/theme';

import { useRecapWords } from './look';

const LOGO = bourgeonPath(BOURGEON.c1x, BOURGEON.c1y, BOURGEON.r1, BOURGEON.c2x, BOURGEON.c2y, BOURGEON.r2, BOURGEON.rf);
const LEFT = 92;
/** Where the figures end and their words begin. */
const COLUMN = 400;

/**
 * The recap as an image to share, the milestone's card with more to say: its
 * days, what was done, the favourite food. No goal, no weight, no calories,
 * no photo. Words only: an emoji doesn't draw in an SVG on every phone.
 */
export function RecapCard({ ref, recap, width }: { ref?: Ref<Svg>; recap: Recap; width: number }) {
  const { plural, t, locale } = useI18n();
  const words = useRecapWords();
  const title = wrapWords(words.title(recap), 14);
  const stats = cardStats(recap);
  const favourite = recap.topFoods[0]?.name;
  // Each part under the one before, whether the title takes one line or two.
  const dates = 326 + title.length * 112;
  const figures = dates + 146;
  return (
    <Svg ref={ref} width={width} height={(width * CARD.height) / CARD.width} viewBox={`0 0 ${CARD.width} ${CARD.height}`}>
      <HorizonDrawing light={MOMENT_LIGHTS[recap.kind]} width={CARD.width} height={CARD.height} x={0.86} top={0.91} />

      <G transform="translate(92 92) scale(0.95)">
        <Path d={LOGO} fill="#FFFFFF" />
      </G>
      <Text x={210} y={162} fill="#FFFFFF" fontSize={60} fontFamily={Fonts.title}>
        Symbiose
      </Text>

      {title.map((line, i) => (
        <Text key={line} x={LEFT} y={352 + i * 112} fill="#FFFFFF" fontSize={104} fontFamily={Fonts.display}>
          {line}
        </Text>
      ))}
      <Text x={LEFT} y={dates} fill="#FFFFFF" fillOpacity={0.8} fontSize={44} fontFamily={Fonts.accent}>
        {words.dates(recap)}
      </Text>

      {stats.map(({ stat, value }, i) => (
        <G key={stat}>
          <Text x={COLUMN - 28} y={figures + i * 108} fill="#FFFFFF" fontSize={96} fontFamily={Fonts.display} textAnchor="end">
            {formatNumber(value, locale)}
          </Text>
          <Text x={COLUMN} y={figures - 6 + i * 108} fill="#FFFFFF" fillOpacity={0.92} fontSize={48} fontFamily={Fonts.title}>
            {plural(`recap.card.${stat}`, value)}
          </Text>
        </G>
      ))}

      {favourite ? (
        <G>
          <Text x={LEFT} y={1122} fill="#FFFFFF" fillOpacity={0.8} fontSize={40} fontFamily={Fonts.accent}>
            {t('recap.card.favourite')}
          </Text>
          {/* A long name gets smaller rather than cut. */}
          <Text x={LEFT} y={1190} fill="#FFFFFF" fontSize={Math.min(64, 1500 / favourite.length)} fontFamily={Fonts.title}>
            {favourite}
          </Text>
        </G>
      ) : null}
      <Text x={CARD.width / 2} y={1282} fill="#FFFFFF" fillOpacity={0.7} fontSize={34} fontFamily={Fonts.accent} letterSpacing={2} textAnchor="middle">
        symbiose.synapsr.io
      </Text>
    </Svg>
  );
}
