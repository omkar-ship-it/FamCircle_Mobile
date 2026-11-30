import { useEffect, useState } from "react";
import { Dimensions, Keyboard, Platform } from "react-native";

/**
 * How much of the screen the keyboard covers, from the bottom edge.
 * Android apps now draw edge to edge, so the system no longer shrinks the
 * window for the keyboard: screens lift their own input bars by this much.
 */
export function useKeyboard() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      const fromBottom = ios ? Dimensions.get("screen").height - e.endCoordinates.screenY : e.endCoordinates.height;
      setH(Math.max(0, Math.round(fromBottom)));
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setH(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return h;
}
