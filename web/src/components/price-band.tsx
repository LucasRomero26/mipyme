import { cssVars } from "@/lib/css-vars";
import "./price-band.css";

type Props = {
  low: number;
  high: number;
  at: number;
  typicalLabel: string;
  typical: string;
  lowLabel: string;
  rangeLabel: string;
  highLabel: string;
  lowTick: string;
  highTick: string;
};

// Positions are percentages of the bar's width (see bandPositions): the usual range spans low..high, the pin sits at `at`.
export function PriceBand(p: Props) {
  const style = cssVars({ lo: `${p.low}%`, hi: `${p.high}%`, at: `${p.at}%` });
  return (
    <div className="pb price-band" style={style}>
      <div className="pb-pin">
        <span>
          <small>{p.typicalLabel}</small>
          <b>{p.typical}</b>
        </span>
      </div>
      <div className="pb-bar">
        <span className="pb-z" style={cssVars({ k: 0 })}>{p.lowLabel}</span>
        <span className="pb-z mid" style={cssVars({ k: 1 })}>{p.rangeLabel}</span>
        <span className="pb-z" style={cssVars({ k: 2 })}>{p.highLabel}</span>
      </div>
      <div className="pb-ticks">
        <span>{p.lowTick}</span>
        <span>{p.highTick}</span>
      </div>
    </div>
  );
}
