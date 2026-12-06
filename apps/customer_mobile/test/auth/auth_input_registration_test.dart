import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/domain/auth_input.dart';

void main() {
  test('username follows the backend format and remains optional', () {
    expect(AuthInput.username(''), isNull);
    expect(AuthInput.username('ada_01'), isNull);
    expect(AuthInput.username('a'), isNotNull);
    expect(AuthInput.username('has spaces'), isNotNull);
    expect(AuthInput.username('name!'), isNotNull);
    expect(AuthInput.username('a' * 41), isNotNull);
  });

  test('local Nigerian and full international phones normalize to E.164', () {
    expect(AuthInput.normalizeRegistrationPhone(''), isNull);
    expect(
      AuthInput.normalizeRegistrationPhone('0801 234 5678'),
      '+2348012345678',
    );
    expect(
      AuthInput.normalizeRegistrationPhone('234 801 234 5678'),
      '+2348012345678',
    );
    expect(
      AuthInput.normalizeRegistrationPhone('+44 (20) 1234-5678'),
      '+442012345678',
    );
    for (final phone in [
      'not a phone',
      '123',
      '+0123456789',
      '++2348012345678',
    ]) {
      expect(
        AuthInput.normalizeRegistrationPhone(phone),
        isNull,
        reason: phone,
      );
      expect(AuthInput.registrationPhone(phone), isNotNull, reason: phone);
    }
    expect(AuthInput.registrationPhone(''), isNull);
  });

  test(
    'displayed birth dates serialize to ISO and reject invalid or future dates',
    () {
      expect(AuthInput.normalizeRegistrationDate('02/01/1998'), '1998-01-02');
      expect(AuthInput.normalizeRegistrationDate('31/02/1998'), isNull);
      expect(AuthInput.registrationDateOfBirth(''), isNull);
      expect(
        AuthInput.registrationDateOfBirth(
          '03/01/2000',
          today: DateTime(2000, 1, 2),
        ),
        'Date of birth cannot be in the future.',
      );
      expect(
        AuthInput.registrationDateOfBirth(
          '02/01/2000',
          today: DateTime(2000, 1, 2),
        ),
        isNull,
      );
    },
  );

  test(
    'address is optional but follows backend length limits when supplied',
    () {
      expect(AuthInput.registrationAddress(''), isNull);
      expect(AuthInput.registrationAddress('12 Main Street'), isNull);
      expect(AuthInput.registrationAddress('x'), isNotNull);
      expect(AuthInput.registrationAddress('x' * 501), isNotNull);
    },
  );

  test('registration password uses the approved twelve-character minimum', () {
    expect(AuthInput.registrationPassword(''), 'Password is required');
    expect(AuthInput.registrationPassword('12345678901'), isNotNull);
    expect(AuthInput.registrationPassword('123456789012'), isNull);
    expect(AuthInput.registrationPassword(' 12345678901 '), isNull);
  });
}
