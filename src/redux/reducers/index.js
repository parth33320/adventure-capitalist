import { combineReducers } from "redux";
import balance from "./balance";
import businesses from "./businesses";
import managers from "./managers";
import awayEarning from "./awayEarning";
import features from "./features";
import learning from "./learning";

export default combineReducers({ balance, businesses, managers, awayEarning, features, learning });
