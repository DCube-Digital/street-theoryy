import { BRAND_STAGE_COORDS, BRAND_STAGE_LAYERS } from '../../assets/brandLogoLayers';

export default function BrandLogoStage({
  stageRef = null,
  playing = false,
  className = '',
  decorative = false,
}) {
  return (
    <div
      ref={stageRef}
      className={`brand-stage${playing ? ' brand-play' : ''}${className ? ` ${className}` : ''}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'STREET.THEORYY clothing brand hanger logo'}
      aria-hidden={decorative ? 'true' : undefined}
    >
      <div className="brand-swing">
        <img
          className="brand-shadow"
          alt=""
          src={BRAND_STAGE_LAYERS.shadow}
          style={BRAND_STAGE_COORDS.shadow}
        />
        <img
          className="brand-hook"
          alt=""
          src={BRAND_STAGE_LAYERS.hook}
          style={BRAND_STAGE_COORDS.hook}
        />
        <img
          className="brand-body"
          alt=""
          src={BRAND_STAGE_LAYERS.body}
          style={BRAND_STAGE_COORDS.body}
        />
      </div>

      {BRAND_STAGE_LAYERS.w.map((src, index) => (
        <img
          key={`w-${index}`}
          className="brand-ch brand-w"
          alt=""
          src={src}
          style={{ '--i': index, ...BRAND_STAGE_COORDS.w[index] }}
        />
      ))}

      {BRAND_STAGE_LAYERS.t.map((src, index) => (
        <img
          key={`t-${index}`}
          className="brand-ch brand-t"
          alt=""
          src={src}
          style={{ '--i': index, ...BRAND_STAGE_COORDS.t[index] }}
        />
      ))}

      <img
        className="brand-rule brand-rl"
        alt=""
        src={BRAND_STAGE_LAYERS.ruleLeft}
        style={BRAND_STAGE_COORDS.ruleLeft}
      />
      <img
        className="brand-rule brand-rr"
        alt=""
        src={BRAND_STAGE_LAYERS.ruleRight}
        style={BRAND_STAGE_COORDS.ruleRight}
      />
    </div>
  );
}
