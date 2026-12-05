<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\AuthService;
use App\Auth\Csrf;
use App\Auth\SessionGuard;
use App\Http\ApiException;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Support\Validator;

final class AuthController
{
    public function __construct(private readonly ?AuthService $auth = null)
    {
    }

    public function register(Request $request, array $params = []): JsonResponse
    {
        $user = $this->service()->register($request->json());
        SessionGuard::login($user['id']);

        return JsonResponse::ok(['user' => $user, 'csrf_token' => Csrf::token()], 201);
    }

    public function login(Request $request, array $params = []): JsonResponse
    {
        $body = $request->json();
        $v = new Validator();
        $email = $v->string('email', $body['email'] ?? null, 1, 190);
        $password = $body['password'] ?? null;
        if (!is_string($password) || $password === '') {
            $v->add('password', 'Pole jest wymagane');
        }
        $v->assertValid();

        $user = $this->service()->login($email, $password, $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
        SessionGuard::login($user['id']);

        return JsonResponse::ok(['user' => $user, 'csrf_token' => Csrf::token()]);
    }

    public function logout(Request $request, array $params = []): JsonResponse
    {
        SessionGuard::logout();

        return JsonResponse::ok(null, 204);
    }

    public function me(Request $request, array $params = []): JsonResponse
    {
        $id = SessionGuard::currentUserId();
        $user = $id === null ? null : $this->service()->findUser($id);
        if ($user === null) {
            if ($id !== null) {
                SessionGuard::logout(); // account vanished
            }
            throw new ApiException(401, 'unauthenticated', 'Nie jesteś zalogowany.');
        }

        return JsonResponse::ok(['user' => $user, 'csrf_token' => Csrf::token()]);
    }

    private function service(): AuthService
    {
        return $this->auth ?? AuthService::make();
    }
}
