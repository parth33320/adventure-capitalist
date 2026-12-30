import { combineReducers } from "redux";
import balance from "./balance";
import businesses from "./businesses";
import managers from "./managers";
import awayEarning from "./awayEarning";
import features from "./features";
import learning from "./learning";
import empire from "./empire";

export default combineReducers({ balance, businesses, managers, awayEarning, features, learning, empire });
