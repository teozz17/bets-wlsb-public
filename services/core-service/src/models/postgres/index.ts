import User from './user.model';
import Wallet from './wallet.model';
import Bet from './bet.model';
import WalletTransaction from './walletTransaction.model';
import Event from './event.model';
import EventResult from './eventResult.model';
import { DynamicRule } from './rules.model';

User.hasOne(Wallet, { foreignKey: 'user_id' });
Wallet.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(Bet, { foreignKey: 'user_id' });
Bet.belongsTo(User, { foreignKey: 'user_id' });

Event.hasMany(Bet, { foreignKey: 'event_id' });
Bet.belongsTo(Event, { foreignKey: 'event_id' });

Wallet.hasMany(WalletTransaction, { foreignKey: 'wallet_id' });
WalletTransaction.belongsTo(Wallet, { foreignKey: 'wallet_id' });

Bet.hasOne(WalletTransaction, { foreignKey: 'bet_id' });
WalletTransaction.belongsTo(Bet, { foreignKey: 'bet_id' });

Event.hasOne(EventResult, { foreignKey: 'event_id' });
EventResult.belongsTo(Event, { foreignKey: 'event_id' });

export { User, Wallet, Bet, WalletTransaction, Event, EventResult, DynamicRule };