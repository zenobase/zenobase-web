import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

const config = new pulumi.Config();
const certificateArn = config.require("certificateArn");
const webOriginPath = config.get("webOriginPath") || "";
const apiHostname = config.get("apiHostname") || "";

// S3 bucket
const bucket = new aws.s3.Bucket("zenobase-web", {
    bucket: "zenobase-web",
});

new aws.s3.BucketPublicAccessBlock("zenobase-web", {
    bucket: bucket.id,
    blockPublicAcls: true,
    blockPublicPolicy: true,
    ignorePublicAcls: true,
    restrictPublicBuckets: true,
});

// CloudFront OAC
const oac = new aws.cloudfront.OriginAccessControl("zenobase-web", {
    name: "zenobase-web",
    originAccessControlOriginType: "s3",
    signingBehavior: "always",
    signingProtocol: "sigv4",
});

// Redirects www → apex, keeping the query string. Included in both viewer-request functions below.
const redirectWww = `
function redirectWww(request) {
    if (request.headers.host.value !== 'www.zenobase.com') {
        return null;
    }
    var query = request.rawQueryString();
    return {
        statusCode: 301,
        statusDescription: 'Moved Permanently',
        headers: { location: { value: 'https://zenobase.com' + request.uri + (query ? '?' + query : '') } },
    };
}
`;

// CloudFront function to redirect www → apex and rewrite subdirectory URLs to index.html
// (defaultRootObject only applies to the root URL, not subdirectories)
const rewriteFunction = new aws.cloudfront.Function("rewrite-uri", {
    name: "zenobase-web-rewrite-uri",
    runtime: "cloudfront-js-2.0",
    code: `${redirectWww}
function handler(event) {
    var request = event.request;
    var redirect = redirectWww(request);
    if (redirect) {
        return redirect;
    }
    var uri = request.uri;
    if (uri.endsWith('/')) {
        request.uri += 'index.html';
    } else if (!uri.includes('.')) {
        request.uri += '/index.html';
    }
    return request;
}
`,
});

// Standalone www → apex redirect for cache behaviors that don't use the rewrite function
const wwwRedirect = new aws.cloudfront.Function("www-redirect", {
    name: "www-redirect",
    runtime: "cloudfront-js-2.0",
    code: `${redirectWww}
function handler(event) {
    return redirectWww(event.request) || event.request;
}
`,
});

// Custom security headers policy (replaces Managed-SecurityHeadersPolicy, adding CSP and Permissions-Policy)
const securityHeadersPolicy = new aws.cloudfront.ResponseHeadersPolicy("zenobase-web-security-headers", {
    name: "zenobase-web-security-headers",
    securityHeadersConfig: {
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: "DENY", override: true },
        xssProtection: { override: true, protection: true, modeBlock: true },
        strictTransportSecurity: {
            override: true,
            accessControlMaxAgeSec: 63072000,
            includeSubdomains: false,
            preload: false,
        },
        referrerPolicy: {
            override: true,
            referrerPolicy: "strict-origin-when-cross-origin",
        },
        contentSecurityPolicy: {
            override: true,
            contentSecurityPolicy: [
                "default-src 'none'",
                "script-src 'self' https://maps.googleapis.com",
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
                "img-src 'self' https://maps.gstatic.com https://*.googleapis.com data:",
                "font-src 'self' https://fonts.gstatic.com",
                "connect-src 'self' https://api.zenobase.com https://auth.zenobase.com https://*.sentry.io https://*.googleapis.com",
                "worker-src blob:",
                "child-src blob:",
                "frame-src https://auth.zenobase.com",
                "object-src 'none'",
                "base-uri 'self'",
                "form-action 'self'",
                "frame-ancestors 'none'",
            ].join("; "),
        },
    },
    customHeadersConfig: {
        items: [{
            header: "Permissions-Policy",
            value: [
                "accelerometer=()",
                "autoplay=()",
                "camera=()",
                "cross-origin-isolated=()",
                "display-capture=()",
                "encrypted-media=()",
                "fullscreen=()",
                "geolocation=(self)",
                "gyroscope=()",
                "keyboard-map=()",
                "magnetometer=()",
                "microphone=()",
                "midi=()",
                "payment=()",
                "picture-in-picture=()",
                "publickey-credentials-get=()",
                "screen-wake-lock=()",
                "sync-xhr=(self)",
                "usb=()",
                "xr-spatial-tracking=()",
            ].join(", "),
            override: true,
        }],
    },
});

// CloudFront distribution
const distribution = new aws.cloudfront.Distribution("zenobase-web", {
    origins: [
        {
            domainName: bucket.bucketRegionalDomainName,
            originId: "s3",
            originPath: webOriginPath,
            originAccessControlId: oac.id,
        },
        ...(apiHostname ? [{
            domainName: apiHostname,
            originId: "api",
            customOriginConfig: {
                httpPort: 80,
                httpsPort: 443,
                originProtocolPolicy: "https-only",
                originSslProtocols: ["TLSv1.2"],
            },
        }] : []),
    ],
    enabled: true,
    defaultRootObject: "index.html",
    aliases: ["zenobase.com", "www.zenobase.com"],
    viewerCertificate: {
        acmCertificateArn: certificateArn,
        sslSupportMethod: "sni-only",
        minimumProtocolVersion: "TLSv1.2_2021",
    },
    // Third-party OAuth providers redirect to /oauth/callback/* via browser
    // navigation (not $http), so it's proxied to the backend, which answers
    // with a bodyless 303 back to the SPA.
    orderedCacheBehaviors: apiHostname ? [
        {
            pathPattern: "/oauth/callback/*",
            allowedMethods: ["GET", "HEAD", "OPTIONS"],
            cachedMethods: ["GET", "HEAD"],
            targetOriginId: "api",
            viewerProtocolPolicy: "redirect-to-https",
            forwardedValues: {
                queryString: true,
                cookies: { forward: "none" },
            },
            responseHeadersPolicyId: securityHeadersPolicy.id,
            functionAssociations: [{
                eventType: "viewer-request",
                functionArn: wwwRedirect.arn,
            }],
            defaultTtl: 0,
            minTtl: 0,
            maxTtl: 0,
        },
    ] : [],
    defaultCacheBehavior: {
        allowedMethods: ["GET", "HEAD", "OPTIONS"],
        cachedMethods: ["GET", "HEAD"],
        targetOriginId: "s3",
        viewerProtocolPolicy: "redirect-to-https",
        compress: true,
        forwardedValues: {
            queryString: false,
            cookies: { forward: "none" },
        },
        responseHeadersPolicyId: securityHeadersPolicy.id,
        functionAssociations: [{
            eventType: "viewer-request",
            functionArn: rewriteFunction.arn,
        }],
    },
    httpVersion: "http2and3",
    priceClass: "PriceClass_100",
    restrictions: {
        geoRestriction: {
            restrictionType: "none",
        },
    },
}, webOriginPath ? {} : { ignoreChanges: ["origins"] });

// S3 bucket policy — TLS only, allow CloudFront OAC access
new aws.s3.BucketPolicy("zenobase-web", {
    bucket: bucket.id,
    policy: pulumi.all([bucket.arn, distribution.arn]).apply(([bucketArn, distArn]) =>
        JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Sid: "DenyInsecureTransport",
                    Effect: "Deny",
                    Principal: "*",
                    Action: "s3:*",
                    Resource: [bucketArn, `${bucketArn}/*`],
                    Condition: { Bool: { "aws:SecureTransport": "false" } },
                },
                {
                    Sid: "AllowCloudFrontOAC",
                    Effect: "Allow",
                    Principal: { Service: "cloudfront.amazonaws.com" },
                    Action: "s3:GetObject",
                    Resource: `${bucketArn}/*`,
                    Condition: {
                        StringEquals: {
                            "AWS:SourceArn": distArn,
                        },
                    },
                },
            ],
        }),
    ),
});

// GitHub Actions IAM roles
const oidcProvider = aws.iam.getOpenIdConnectProvider({
    url: "https://token.actions.githubusercontent.com",
});

const githubActionsTrust = (subject: string) => oidcProvider.then(provider =>
    JSON.stringify({
        Version: "2012-10-17",
        Statement: [{
            Effect: "Allow",
            Principal: { Federated: provider.arn },
            Action: "sts:AssumeRoleWithWebIdentity",
            Condition: {
                StringEquals: {
                    "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
                    "token.actions.githubusercontent.com:sub": `repo:zenobase/zenobase-web:${subject}`,
                },
            },
        }],
    }),
);

// Deploy and Cleanup workflows: jobs in the prod environment, which only allows main.
const githubActionsRole = new aws.iam.Role("GitHubActionsZenobaseWeb", {
    name: "GitHubActionsZenobaseWeb",
    assumeRolePolicy: githubActionsTrust("environment:prod"),
});

new aws.iam.RolePolicy("GitHubActionsZenobaseWeb", {
    role: githubActionsRole.id,
    policy: pulumi.all([bucket.arn, distribution.arn]).apply(([bucketArn, distArn]) =>
        JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                // Only Cleanup uses S3
                {
                    Effect: "Allow",
                    Action: "s3:DeleteObject",
                    Resource: `${bucketArn}/*`,
                },
                {
                    Effect: "Allow",
                    Action: "s3:ListBucket",
                    Resource: bucketArn,
                },
                {
                    Effect: "Allow",
                    Action: [
                        "cloudfront:CreateInvalidation",
                        "cloudfront:GetDistribution",
                        "cloudfront:UpdateDistribution",
                        "cloudfront:ListTagsForResource",
                    ],
                    Resource: distArn,
                },
                {
                    Effect: "Allow",
                    Action: [
                        "iam:ListOpenIDConnectProviders",
                        "iam:GetOpenIDConnectProvider",
                    ],
                    Resource: "*",
                },
            ],
        }),
    ),
});

// Build workflow: jobs on main without an environment (a job's environment replaces the ref in the subject).
const githubActionsBuildRole = new aws.iam.Role("GitHubActionsZenobaseWebBuild", {
    name: "GitHubActionsZenobaseWebBuild",
    assumeRolePolicy: githubActionsTrust("ref:refs/heads/main"),
});

new aws.iam.RolePolicy("GitHubActionsZenobaseWebBuild", {
    role: githubActionsBuildRole.id,
    policy: bucket.arn.apply(bucketArn =>
        JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Action: "s3:PutObject",
                    Resource: `${bucketArn}/*`,
                },
                {
                    Effect: "Allow",
                    Action: "s3:ListBucket",
                    Resource: bucketArn,
                },
            ],
        }),
    ),
});

export const bucketName = bucket.bucket;
export const distributionId = distribution.id;
export const domainName = distribution.domainName;
export const githubActionsRoleArn = githubActionsRole.arn;
export const githubActionsBuildRoleArn = githubActionsBuildRole.arn;
