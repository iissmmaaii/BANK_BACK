const User = require('./user');
const Account = require('./account');
const Card = require('./card');
const Passkey = require('./passkey');
const Role = require('./roles');
const UserRole = require('./user-role');
const Phone = require('./device');
const PendingPayment = require('./pending-payment');

function defineAssociations() {
  User.hasMany(Account, { foreignKey: 'userId' });
  Account.belongsTo(User, { foreignKey: 'userId' });

  Account.hasMany(Card, { foreignKey: 'accountId' });
  Card.belongsTo(Account, { foreignKey: 'accountId' });

  User.hasOne(Passkey, { foreignKey: 'userId' });
  Passkey.belongsTo(User, { foreignKey: 'userId' });

  User.hasMany(Card, { foreignKey: 'userId' });
  Card.belongsTo(User, { foreignKey: 'userId' });

  User.belongsToMany(Role, { through: UserRole, foreignKey: 'userId', otherKey: 'roleId' });
  Role.belongsToMany(User, { through: UserRole, foreignKey: 'roleId', otherKey: 'userId' });

  User.hasMany(Phone, { foreignKey: 'userId' });
  Phone.belongsTo(User, { foreignKey: 'userId' });

  PendingPayment.belongsTo(User, { foreignKey: 'userId' });
  PendingPayment.belongsTo(Card, { foreignKey: 'cardId' });
  User.hasMany(PendingPayment, { foreignKey: 'userId' });
  Card.hasMany(PendingPayment, { foreignKey: 'cardId' });

}

module.exports = defineAssociations;
