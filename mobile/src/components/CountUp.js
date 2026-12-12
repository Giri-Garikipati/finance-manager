import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";

/**
 * An amount that counts up smoothly to `value` (in paise) when it first shows, and glides
 * to the new amount when it changes. Fast at first, slowing down at the end.
 *
 * format: turns paise into text, like formatMoney
 */
export default function CountUp({ value, format, style, duration = 700 }) {
  const [shown, setShown] = useState(0);
  const current = useRef(0); // the amount on screen right now, where the next glide starts

  useEffect(() => {
    const from = current.current;
    const started = Date.now();
    let frame;
    function step() {
      const progress = Math.min((Date.now() - started) / duration, 1);
      const eased = 1 - (1 - progress) ** 3; // slows down towards the end
      current.current = Math.round(from + (value - from) * eased);
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return (
    <Text style={style} accessibilityLabel={format(value)}>
      {format(shown)}
    </Text>
  );
}
