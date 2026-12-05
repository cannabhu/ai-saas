// Bundle entry. `document.currentScript` is only set while this script first
// runs, so read it now, synchronously.
import { init } from "./index";

void init(document.currentScript);
